package com.shortlink.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shortlink.identity.application.EmailDelivery;
import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;
import org.mockito.ArgumentCaptor;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;

@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
@Import(JwtTestConfiguration.class)
class JwtLifecycleIT {
    @Container static PostgreSQLContainer<?> db = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine").asCompatibleSubstituteFor("postgres"))
            .withDatabaseName("shortlink").withUsername("shortlink").withPassword("shortlink").withStartupTimeout(Duration.ofMinutes(2));
    @DynamicPropertySource static void database(DynamicPropertyRegistry r) { r.add("spring.datasource.url",db::getJdbcUrl); r.add("spring.datasource.username",db::getUsername); r.add("spring.datasource.password",db::getPassword); }
    @Autowired MockMvc mvc; @Autowired JdbcTemplate jdbc; @Autowired JwtTokenService tokens; @Autowired JwtProperties properties; @MockBean EmailDelivery mail;

    @Test
    void postgresMockMvcJourneyProvesCookiesCsrfRotationAndGlobalRevocation() throws Exception {
        String email="lifecycle@example.com", password="lifecycle-password-12";
        call("/register", body("email",email,"password",password)).andExpect(status().isAccepted());
        ArgumentCaptor<String> token=ArgumentCaptor.forClass(String.class); verify(mail).sendVerification(eq(email),token.capture());
        call("/verify",body("token",token.getValue())).andExpect(status().isNoContent()); reset(mail);
        Cookies a=login(email,password), b=login(email,password);
        assertThat(a.result.getResponse().getHeaders("Set-Cookie").get(0)).contains("HttpOnly","Secure","SameSite=Lax","Max-Age=900");
        assertThat(a.result.getResponse().getHeaders("Set-Cookie").get(1)).contains("HttpOnly","Secure","SameSite=Lax","Max-Age=604800");
        assertThat(a.result.getResponse().getHeaders("Set-Cookie").get(2)).doesNotContain("HttpOnly");
        call("/logout",a).andExpect(status().isForbidden());
        call("/logout",a,"wrong").andExpect(status().isForbidden());
        call("/refresh",withRefresh(a,"malformed"),a.csrf.getValue()).andExpect(status().isUnauthorized());
        call("/refresh",withRefresh(a,"unknown"),a.csrf.getValue()).andExpect(status().isUnauthorized());
        try { var f=JwtTokenService.class.getDeclaredField("keys"); f.setAccessible(true); var old=new JwtTokenService(properties,Clock.fixed(Instant.now().minus(Duration.ofDays(8)),ZoneOffset.UTC),(java.security.KeyPair)f.get(tokens));
            call("/refresh",withRefresh(a,old.issue("unknown", "expired", 0).refresh().serialize()),a.csrf.getValue()).andExpect(status().isUnauthorized()); } catch (ReflectiveOperationException e) { throw new AssertionError(e); }
        Cookies rotated=refresh(a);
        assertThat(refresh(b).result.getResponse().getStatus()).isEqualTo(204);
        call("/refresh",a,a.csrf.getValue()).andExpect(status().isUnauthorized());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM refresh_sessions WHERE revoked_at IS NULL",Integer.class)).isZero();
        call("/recover",body("email",email)).andExpect(status().isAccepted());
        ArgumentCaptor<String> resetToken=ArgumentCaptor.forClass(String.class); verify(mail).sendReset(eq(email),resetToken.capture());
        MvcResult resetResult=call("/reset",body("token",resetToken.getValue(),"password","replacement-password-12"),rotated).andExpect(status().isNoContent()).andReturn();
        assertThat(resetResult.getResponse().getHeaders("Set-Cookie")).allMatch(x->x.contains("Max-Age=0"));
        call("/refresh",rotated,rotated.csrf.getValue()).andExpect(status().isUnauthorized());
        Cookies logoutSession=login(email,"replacement-password-12");
        call("/logout",logoutSession,"x").andExpect(status().isForbidden());
        MvcResult logout=call("/logout",logoutSession,logoutSession.csrf.getValue()).andExpect(status().isNoContent()).andReturn();
        assertThat(logout.getResponse().getHeaders("Set-Cookie")).allMatch(x->x.contains("Max-Age=0"));
    }

    @Test
    void logoutRevokesSiblingSessions() throws Exception {
        String email = "siblings-" + System.nanoTime() + "@example.com";
        call("/register", body("email",email,"password","siblings-password-12")).andExpect(status().isAccepted());
        ArgumentCaptor<String> token=ArgumentCaptor.forClass(String.class); verify(mail).sendVerification(eq(email),token.capture());
        call("/verify",body("token",token.getValue())).andExpect(status().isNoContent()); reset(mail);
        Cookies first=loginAt(email,"siblings-password-12","10.1.0.1");
        Cookies sibling=loginAt(email,"siblings-password-12","10.1.0.2");
        call("/logout",first,first.csrf.getValue()).andExpect(status().isNoContent());
        call("/refresh",sibling,sibling.csrf.getValue()).andExpect(status().isUnauthorized());
    }
    @Test void managementSecurityProblemsCarryTraceIdsAndDoNotMutate() throws Exception {
        assertProblem(mvc.perform(get("/api/v1/me")).andExpect(status().isUnauthorized()).andReturn(), 401, "AUTHENTICATION_REQUIRED");
        assertProblem(mvc.perform(post("/api/v1/me/links/x/restore").cookie(new Cookie("SL_ACCESS","present"))).andExpect(status().isForbidden()).andReturn(), 403, "CSRF_INVALID");
    }
    private void assertProblem(MvcResult result, int status, String code) throws Exception { var body = new com.fasterxml.jackson.databind.ObjectMapper().readTree(result.getResponse().getContentAsString()); assertThat(body.path("status").asInt()).isEqualTo(status); assertThat(body.path("code").asText()).isEqualTo(code); assertThat(body.path("detail").asText()).isEqualTo("The request is invalid"); assertThat(body.path("traceId").asText()).isNotBlank(); }
    private Cookies login(String e,String p) throws Exception { return Cookies.of(call("/login",body("email",e,"password",p)).andExpect(status().isNoContent()).andReturn()); }
    private Cookies loginAt(String e,String p,String ip) throws Exception { return Cookies.of(mvc.perform(post("/api/v1/auth/login").with(r->{r.setRemoteAddr(ip);return r;}).contentType(MediaType.APPLICATION_JSON).content(new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(body("email",e,"password",p)))).andExpect(status().isNoContent()).andReturn()); }
    private Cookies refresh(Cookies c) throws Exception { return Cookies.of(call("/refresh",c,c.csrf.getValue()).andExpect(status().isNoContent()).andReturn()); }
    private ResultActions call(String path,Map<String,String> body) { return call(path,body,new Cookie[0],null); }
    private ResultActions call(String path,Cookies c) { return call(path,null,new Cookie[]{c.access,c.refresh,c.csrf},null); }
    private ResultActions call(String path,Cookies c,String csrf) { return call(path,null,new Cookie[]{c.access,c.refresh,c.csrf},csrf); }
    private Cookies withRefresh(Cookies c,String value) { return new Cookies(c.access,new Cookie("SL_REFRESH",value),c.csrf,c.result); }
    private ResultActions call(String path,Map<String,String> body,Cookies c) { return call(path,body,new Cookie[]{c.access,c.refresh,c.csrf},c.csrf.getValue()); }
    private ResultActions call(String path,Map<String,String> body,Cookie[] cookies,String csrf) {
        var b=post("/api/v1/auth"+path).contentType(MediaType.APPLICATION_JSON); try { if(body!=null)b.content(new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(body)); } catch(Exception e) { throw new IllegalStateException(e); }
        if(cookies.length>0)b.cookie(cookies); if(csrf!=null)b.header("X-XSRF-TOKEN",csrf); try { return mvc.perform(b); } catch(Exception e) { throw new IllegalStateException(e); }
    }
    private static Map<String,String> body(String... values) { var m=new java.util.HashMap<String,String>(); for(int i=0;i<values.length;i+=2)m.put(values[i],values[i+1]); return m; }
    record Cookies(Cookie access,Cookie refresh,Cookie csrf,MvcResult result) { static Cookies of(MvcResult r) { return new Cookies(r.getResponse().getCookie("SL_ACCESS"),r.getResponse().getCookie("SL_REFRESH"),r.getResponse().getCookie("XSRF-TOKEN"),r); } }
}

package com.shortlink.url;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.shortlink.caller.CallerContext;
import com.shortlink.url.application.*;
import com.shortlink.url.domain.ShortLinkStatus;
import com.shortlink.url.infrastructure.http.OwnerLinkController;
import com.shortlink.url.infrastructure.http.ProblemDetailsAdvice;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class OwnerLinkControllerTest {
    MockMvc mvc; OwnerLinkManagementService service; UUID owner=UUID.randomUUID();
    @BeforeEach void setUp() { service=mock(OwnerLinkManagementService.class); CallerContext c=()->Optional.of(owner); mvc=MockMvcBuilders.standaloneSetup(new OwnerLinkController(service,c)).setControllerAdvice(new ProblemDetailsAdvice()).build(); }
    @Test void listsExactPublicFields() throws Exception {
        Instant t=Instant.parse("2026-01-01T00:00:00Z");
        when(service.list(owner,"active",20,null,"story")).thenReturn(new OwnerLinkPage(List.of(new OwnerLinkView("Ab12","My-Story","https://shortlink.local/r/My-Story","https://example.com",t,t.plusSeconds(60),ShortLinkStatus.ACTIVE,null,null)),"next"));
        mvc.perform(get("/api/v1/me/links").param("filter","active").param("q","story")).andExpect(status().isOk()).andExpect(jsonPath("$.items[0].alias").value("My-Story")).andExpect(jsonPath("$.items[0].shortUrl").value("https://shortlink.local/r/My-Story")).andExpect(jsonPath("$.items[0].ownerId").doesNotExist()).andExpect(jsonPath("$.nextCursor").value("next"));
        verify(service).list(owner,"active",20,null,"story");
    }
    @Test void mapsQueryAndLifecycleErrors() throws Exception {
        doThrow(new InvalidOwnerLinkQueryException()).when(service).list(owner,"bad",20,null,null); mvc.perform(get("/api/v1/me/links").param("filter","bad")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_OWNER_LINK_QUERY"));
        doThrow(new OwnerLinkNotFoundException()).when(service).delete(owner,"missing"); mvc.perform(delete("/api/v1/me/links/missing")).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RESOURCE_NOT_FOUND"));
        doThrow(new OwnerLinkRestoreExpiredException()).when(service).restore(owner,"old"); mvc.perform(post("/api/v1/me/links/old/restore")).andExpect(status().isGone()).andExpect(jsonPath("$.code").value("RESTORE_WINDOW_EXPIRED"));
    }
    @Test void mutationsReturnNoContent() throws Exception { mvc.perform(delete("/api/v1/me/links/a")).andExpect(status().isNoContent()); mvc.perform(post("/api/v1/me/links/a/restore")).andExpect(status().isNoContent()); verify(service).delete(owner,"a"); verify(service).restore(owner,"a"); }
}

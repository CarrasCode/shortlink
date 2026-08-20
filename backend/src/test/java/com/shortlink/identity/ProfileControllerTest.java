package com.shortlink.identity;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.shortlink.caller.CallerContext;
import com.shortlink.identity.application.IdentityService;
import com.shortlink.identity.infrastructure.ProfileController;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ProfileControllerTest {
    @Test void returnsOnlyVerifiedEmail() throws Exception { UUID id=UUID.randomUUID(); IdentityService service=mock(IdentityService.class); when(service.profile(id)).thenReturn(new IdentityService.Profile("owner@example.com",true)); MockMvc mvc=MockMvcBuilders.standaloneSetup(new ProfileController(service,()->Optional.of(id))).build(); mvc.perform(get("/api/v1/me")).andExpect(status().isOk()).andExpect(content().json("{\"email\":\"owner@example.com\",\"emailVerified\":true}")); }
}

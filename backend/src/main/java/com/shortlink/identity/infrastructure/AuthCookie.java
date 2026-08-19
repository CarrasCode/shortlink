package com.shortlink.identity.infrastructure;

import jakarta.servlet.http.Cookie;
import java.time.Duration;
import org.springframework.http.ResponseCookie;

public final class AuthCookie {
    private AuthCookie() { }
    public static ResponseCookie token(String name,String value,Duration ttl,boolean secure) { return ResponseCookie.from(name,value).httpOnly(true).secure(secure).sameSite("Lax").path("/").maxAge(ttl).build(); }
    public static ResponseCookie csrf(String value,boolean secure) { return ResponseCookie.from("XSRF-TOKEN",value).httpOnly(false).secure(secure).sameSite("Lax").path("/").maxAge(Duration.ofDays(7)).build(); }
    public static ResponseCookie clear(String name,boolean secure) { return ResponseCookie.from(name,"").httpOnly(!"XSRF-TOKEN".equals(name)).secure(secure).sameSite("Lax").path("/").maxAge(Duration.ZERO).build(); }
}

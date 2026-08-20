package com.shortlink.url.application;
import java.util.List;
public record OwnerLinkPage(List<OwnerLinkView> items, String nextCursor) { }

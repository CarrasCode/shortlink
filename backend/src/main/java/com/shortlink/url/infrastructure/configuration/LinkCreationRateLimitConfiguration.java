package com.shortlink.url.infrastructure.configuration;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(LinkCreationRateLimitProperties.class)
public class LinkCreationRateLimitConfiguration { }

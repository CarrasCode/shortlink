package com.shortlink.analytics;

import java.time.*;
import java.util.*;
import java.util.function.*;
import org.springframework.stereotype.Service;

@Service
public class OwnerAnalyticsService {
    private static final Duration FRESHNESS = Duration.ofMinutes(5);
    private static final int MAX_VISIBLE_COUNTRIES = 5;
    private final AnalyticsAggregateReader reader; private final AnalyticsOwnerLinkReader links; private final Clock clock;
    public OwnerAnalyticsService(AnalyticsAggregateReader reader, AnalyticsOwnerLinkReader links, Clock clock) {
        this.reader=reader; this.links=links; this.clock=clock;
    }
    public OwnerAnalyticsResponse read(UUID owner, String code) {
        UUID link=links.find(owner,code).orElseThrow(AnalyticsNotFoundException::new);
        LocalDate today=today(), start=AnalyticsRetention.start(today);
        return readSnapshot(() -> reader.read(link, start, today), start, today);
    }

    public OwnerAnalyticsResponse readOwner(UUID owner) {
        LocalDate today=today(), start=AnalyticsRetention.start(today);
        return readSnapshot(() -> reader.readOwner(owner, start, today), start, today);
    }

    private OwnerAnalyticsResponse readSnapshot(Supplier<AnalyticsReadSnapshot> read, LocalDate start, LocalDate today) {
        AnalyticsReadSnapshot snapshot;
        try { snapshot=read.get(); } catch (RuntimeException e) { throw new AnalyticsReadUnavailableException(e); }
        Map<LocalDate,Long> days=new HashMap<>(); Map<String,Long> countries=new HashMap<>(); Map<String,Long> bots=new HashMap<>();
        bots.put(AnalyticsObservation.BOT_IDENTIFIED,0L); bots.put(AnalyticsObservation.NOT_IDENTIFIED_AS_BOT,0L);
        snapshot.daily().forEach(row -> { days.merge(row.date(),row.count(),Long::sum); bots.merge(row.botLabel(),row.count(),Long::sum); String c="ZZ".equals(row.countryCode())?"Unknown":row.countryCode(); countries.merge(c,row.count(),Long::sum); });
        List<Map.Entry<String,Long>> ranked=countries.entrySet().stream()
                .filter(e->!e.getKey().equals("Unknown"))
                .sorted(Map.Entry.<String,Long>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey()))
                .toList();
        Map<String,Long> visible=new LinkedHashMap<>();
        if(countries.containsKey("Unknown")) visible.put("Unknown",countries.get("Unknown"));
        long other=0;
        for(int i=0;i<ranked.size();i++){ if(i<MAX_VISIBLE_COUNTRIES) visible.put(ranked.get(i).getKey(),ranked.get(i).getValue()); else other+=ranked.get(i).getValue(); }
        if(other>0) visible.put("Other",other); List<OwnerAnalyticsResponse.Daily> daily=new ArrayList<>();
        for(LocalDate d=start;!d.isAfter(today);d=d.plusDays(1)) daily.add(new OwnerAnalyticsResponse.Daily(d,days.getOrDefault(d,0L)));
        Instant asOf=snapshot.dataAsOf()==null?clock.instant():snapshot.dataAsOf();
        return new OwnerAnalyticsResponse(snapshot.lifetimeTotal(),daily,Map.copyOf(visible),Map.copyOf(bots),start,asOf,
                !asOf.plus(FRESHNESS).isAfter(clock.instant()));
    }

    private LocalDate today() { return LocalDate.now(clock); }
}

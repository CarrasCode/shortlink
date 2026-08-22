package com.shortlink.analytics;

import com.shortlink.url.domain.ShortLink;
import java.time.Instant;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.annotation.Autowired;

@Component
public final class AsyncAnalyticsObserver implements AnalyticsObserver, AutoCloseable {
    private record Pending(ShortLink link, String peer, String userAgent, String clientIp) { }
    private final AnalyticsAggregateStore store;
    private final BotClassifier bots;
    private final TransientCountryResolver countries;
    private final ArrayBlockingQueue<Pending> queue;
    private final AnalyticsObserverMetrics metrics = new AnalyticsObserverMetrics();
    private final Thread worker;

    public AsyncAnalyticsObserver(AnalyticsAggregateStore store, BotClassifier bots) {
        this(store, bots, new TransientCountryResolver(false, java.util.Set.of()), 256, true);
    }

    @Autowired
    public AsyncAnalyticsObserver(AnalyticsAggregateStore store, BotClassifier bots, TransientCountryResolver countries) {
        this(store, bots, countries, 256, true);
    }

    AsyncAnalyticsObserver(AnalyticsAggregateStore store, BotClassifier bots, TransientCountryResolver countries,
                           int capacity, boolean startWorker) {
        this.store = store; this.bots = bots; this.countries = countries; this.queue = new ArrayBlockingQueue<>(capacity);
        this.worker = new Thread(this::run, "analytics-observer"); this.worker.setDaemon(true);
        if (startWorker) this.worker.start();
    }

    @Override
    public void offer(ShortLink link, String peerAddress, String userAgent, String clientIp) {
        if (link == null || link.ownerId() == null) { metrics.markIneligible(); return; }
        if (!queue.offer(new Pending(link, peerAddress, userAgent, clientIp))) metrics.queueDrop();
    }

    void processOne() { Pending pending = queue.poll(); if (pending != null) write(pending); }
    void awaitProcessed(long count, long timeout, TimeUnit unit) throws InterruptedException {
        long deadline = System.nanoTime() + unit.toNanos(timeout);
        while (metrics.writeFailures() + metrics.unknownCountry() < count && System.nanoTime() < deadline) Thread.sleep(5);
    }
    public AnalyticsObserverMetrics metrics() { return metrics; }
    private void run() { while (!Thread.currentThread().isInterrupted()) { try { write(queue.take()); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } } }
    private void write(Pending p) {
        String country = countries.resolve(p.peer(), p.clientIp());
        if (TransientCountryResolver.UNKNOWN.equals(country)) metrics.markUnknownCountry();
        try { store.record(new AnalyticsObservation(p.link().id(), p.link().ownerId(), Instant.now(), country, bots.classify(p.userAgent()))); }
        catch (RuntimeException failure) { metrics.writeFailure(); }
    }
    @Override public void close() { worker.interrupt(); }
}

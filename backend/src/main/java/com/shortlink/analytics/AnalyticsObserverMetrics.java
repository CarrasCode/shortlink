package com.shortlink.analytics;

import java.util.concurrent.atomic.LongAdder;

public final class AnalyticsObserverMetrics {
    private final LongAdder ineligible = new LongAdder();
    private final LongAdder queueDrops = new LongAdder();
    private final LongAdder writeFailures = new LongAdder();
    private final LongAdder unknownCountry = new LongAdder();

    void markIneligible() { ineligible.increment(); }
    void queueDrop() { queueDrops.increment(); }
    void writeFailure() { writeFailures.increment(); }
    void markUnknownCountry() { unknownCountry.increment(); }
    public long ineligible() { return ineligible.sum(); }
    public long queueDrops() { return queueDrops.sum(); }
    public long writeFailures() { return writeFailures.sum(); }
    public long unknownCountry() { return unknownCountry.sum(); }
}

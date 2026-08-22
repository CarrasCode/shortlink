FROM eclipse-temurin:21-jdk-jammy AS build
WORKDIR /workspace
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN chmod +x mvnw
COPY src src
ARG VCS_REF=unknown
ARG BUILD_TOOL_VERSION=unknown
RUN ./mvnw -B -ntp -DskipTests package

FROM eclipse-temurin:21-jre-jammy
ARG VCS_REF=unknown
ARG BUILD_TOOL_VERSION=unknown
LABEL org.opencontainers.image.revision="$VCS_REF" \
      org.opencontainers.image.build-tool="$BUILD_TOOL_VERSION"
RUN apt-get update \
    && apt-get install --no-install-recommends --yes curl \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --create-home app
WORKDIR /app
COPY --from=build /workspace/target/shortlink-0.0.1-SNAPSHOT.jar app.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]

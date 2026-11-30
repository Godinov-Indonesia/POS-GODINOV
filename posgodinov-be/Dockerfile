# Build stage
FROM golang:1.26-alpine AS builder

WORKDIR /app

# Copy module files and download dependencies
COPY go.mod go.sum ./
RUN go mod download

# Copy source code
COPY . .

# Build the application and restore CLI
RUN CGO_ENABLED=0 GOOS=linux go build -o main cmd/api/main.go && \
    CGO_ENABLED=0 GOOS=linux go build -o restore cmd/restore/main.go

# Final stage
FROM alpine:latest

# Install tzdata and postgresql-client for pg_dump/psql backup & restore operations
RUN apk --no-cache add tzdata postgresql-client

WORKDIR /app

# Copy binaries from builder
COPY --from=builder /app/main ./main
COPY --from=builder /app/restore ./restore

# Copy database migrations
COPY --from=builder /app/db/migrations ./db/migrations

# Pastikan direktori backup lokal selalu ada & writable
RUN mkdir -p /app/backups && chmod 777 /app/backups

# Expose port
EXPOSE 8080

# Command to run the application
CMD ["./main"]

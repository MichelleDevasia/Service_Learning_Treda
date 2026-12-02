import math
import threading
import time
from abc import ABC, abstractmethod
from collections import defaultdict, deque
from dataclasses import dataclass

from app.core.config import Settings


@dataclass
class RateLimitResult:
    allowed: bool
    remaining: int
    retry_after_seconds: int


class RateLimiterProvider(ABC):
    @abstractmethod
    def check_and_record(self, *, key: str, max_requests: int, window_seconds: int) -> RateLimitResult:
        raise NotImplementedError

    @abstractmethod
    def reset(self) -> None:
        raise NotImplementedError


class InMemorySlidingWindowRateLimiter(RateLimiterProvider):
    """
    Single-process sliding-window rate limiter for local development and single-worker testing.
    NOTE: Does NOT share state across multiple Gunicorn/Uvicorn worker processes in production;
    use a shared Redis-backed provider for multi-worker deployments.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def check_and_record(self, *, key: str, max_requests: int, window_seconds: int) -> RateLimitResult:
        now = time.monotonic()
        cutoff = now - window_seconds

        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= max_requests:
                oldest = bucket[0]
                retry_after = max(1, math.ceil((oldest + window_seconds) - now))
                return RateLimitResult(allowed=False, remaining=0, retry_after_seconds=retry_after)

            bucket.append(now)
            remaining = max(0, max_requests - len(bucket))
            return RateLimitResult(allowed=True, remaining=remaining, retry_after_seconds=0)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


class RedisRateLimiterProvider(RateLimiterProvider):
    """Placeholder abstraction for production multi-worker Redis rate limiting."""

    def __init__(self, redis_url: str) -> None:
        if not redis_url:
            raise RuntimeError("RATE_LIMIT_REDIS_URL must be configured when RATE_LIMIT_PROVIDER=redis.")
        raise RuntimeError(
            "Redis rate limiter requires the 'redis' package and a running Redis server."
        )

    def check_and_record(self, *, key: str, max_requests: int, window_seconds: int) -> RateLimitResult:
        raise NotImplementedError

    def reset(self) -> None:
        pass


_memory_limiter = InMemorySlidingWindowRateLimiter()


def get_rate_limiter(settings: Settings) -> RateLimiterProvider:
    provider = settings.RATE_LIMIT_PROVIDER.lower().strip()
    if provider == "memory":
        return _memory_limiter
    if provider == "redis":
        return RedisRateLimiterProvider(settings.RATE_LIMIT_REDIS_URL)
    raise RuntimeError(f"Unsupported RATE_LIMIT_PROVIDER: {settings.RATE_LIMIT_PROVIDER}")

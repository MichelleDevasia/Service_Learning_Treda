"""Send invalidations only. The class API always rechecks current access."""
import asyncio
from collections import defaultdict
from threading import Lock

_listeners = defaultdict(set)
_lock = Lock()


async def subscribe(uid, *, lifetime=120):
    signal = asyncio.Queue()
    handle = (asyncio.get_running_loop(), signal)
    with _lock:
        _listeners[uid].add(handle)
    try:
        yield ": connected\nretry: 500\n\n"
        # Uvicorn drains HTTP responses before lifespan shutdown. End even
        # busy streams so reload can finish. EventSource reconnects on EOF.
        loop = asyncio.get_running_loop()
        deadline = loop.time() + lifetime
        while (remaining := deadline - loop.time()) > 0:
            try:
                event = await asyncio.wait_for(signal.get(), timeout=min(20, remaining))
            except asyncio.TimeoutError:
                if loop.time() >= deadline:
                    return
                yield ": keepalive\n\n"
            else:
                yield f"data: {event}\n\n"
    finally:
        with _lock:
            _listeners[uid].discard(handle)
            if not _listeners[uid]:
                del _listeners[uid]


def notify(audience, event="refresh"):
    with _lock:
        handles = [handle for uid in audience for handle in _listeners.get(uid, ())]
    for loop, signal in handles:
        try:
            loop.call_soon_threadsafe(signal.put_nowait, event)
        except RuntimeError:
            # The client's event loop has already closed.
            continue

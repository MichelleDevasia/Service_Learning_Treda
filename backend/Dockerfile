FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    ENVIRONMENT=production STORAGE_PROVIDER=supabase \
    CAPTCHA_PROVIDER=turnstile COOKIE_SECURE=true EMAIL_PROVIDER=smtp
WORKDIR /srv/treda
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
    && rm -rf /var/lib/apt/lists/* && useradd --create-home --uid 10001 treda
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && pip check
COPY app/ app/
COPY fonts/ fonts/
COPY alembic/ alembic/
COPY alembic.ini serve.py ./
USER treda
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=6s --start-period=45s CMD python -c "import os,urllib.request; urllib.request.urlopen('http://127.0.0.1:'+os.getenv('PORT','8000')+'/health',timeout=4)"
CMD ["python", "serve.py"]

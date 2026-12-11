FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    HOME=/tmp

WORKDIR /app

RUN groupadd --system --gid 10001 phishguard \
    && useradd --system --uid 10001 --gid phishguard \
       --home-dir /app --shell /usr/sbin/nologin phishguard \
    && mkdir -p /app/data \
    && chown -R 10001:10001 /app

COPY requirements.txt ./
RUN python -m pip install --no-cache-dir -r requirements.txt

COPY --chown=10001:10001 . .

USER 10001:10001

EXPOSE 8000

CMD ["sh", "-c", "alembic upgrade head && python -m app.run"]

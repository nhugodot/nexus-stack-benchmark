FROM python:3.13-slim
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends postgresql-client curl \
 && rm -rf /var/lib/apt/lists/*
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
# verify: lint + format check + Django system check run in the build
RUN ruff check . && ruff format --check . && python manage.py check
EXPOSE 3000
CMD ["sh","-c","until pg_isready -d \"$DATABASE_URL\" -q; do sleep 1; done; python manage.py migrate --noinput && exec gunicorn app.wsgi:application --bind 0.0.0.0:3000 --workers 1 --threads 8 --timeout 60 --access-logfile -"]

# 🚀 EO Digest Deployment Guide

**Complete production deployment instructions for the EO Digest AI Intelligence Platform**

## 📋 Deployment Overview

EO Digest is optimized for deployment on Vercel with comprehensive support for alternative platforms. This guide covers production deployment, environment configuration, monitoring setup, and maintenance procedures.

### **Deployment Architecture**

```mermaid
graph TB
    subgraph "Development Pipeline"
        DEV[Developer] --> GIT[Git Repository]
        GIT --> GITHUB[GitHub Actions]
        GITHUB --> BUILD[Build Process]
        BUILD --> DEPLOY[Deployment]
    end
    
    subgraph "Production Infrastructure"
        DEPLOY --> VERCEL[Vercel Platform]
        VERCEL --> CDN[Global CDN]
        VERCEL --> EDGE[Edge Functions]
        
        subgraph "External Services"
            VERCEL --> SUPABASE[Supabase Database]
            VERCEL --> OPENAI[OpenAI API]
            VERCEL --> ANTHROPIC[Anthropic API]
            VERCEL --> RESEND[Resend Email]
        end
    end
    
    subgraph "Monitoring & Maintenance"
        VERCEL --> ANALYTICS[Vercel Analytics]
        VERCEL --> LOGS[Application Logs]
        VERCEL --> ALERTS[Alert System]
    end
```

## 🔧 Prerequisites

### **System Requirements**

| Component | Requirement | Purpose |
|-----------|-------------|---------|
| **Node.js** | v18.0+ | Runtime environment |
| **npm/yarn/pnpm** | Latest stable | Package management |
| **Git** | v2.0+ | Version control |
| **Vercel CLI** | Latest | Deployment tool |

### **Service Accounts Required**

| Service | Purpose | Required Access Level |
|---------|---------|----------------------|
| **Vercel** | Hosting platform | Pro account recommended |
| **Supabase** | Database & authentication | Free tier sufficient for MVP |
| **OpenAI** | AI analysis | API access with billing |
| **Anthropic** | AI analysis | API access with billing |
| **Resend** | Email delivery | Free tier sufficient |
| **GitHub** | Code repository | Public or private repository |

## 🏗️ Environment Setup

### **Environment Configuration**

Create production environment configuration:

```bash
# .env.production
# Database & Authentication
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
DATABASE_URL=postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres

# AI Providers (at least one required)
OPENAI_API_KEY=sk-your_openai_api_key
ANTHROPIC_API_KEY=sk-ant-your_anthropic_api_key

# Email Service
RESEND_API_KEY=re_your_resend_api_key
RESEND_FROM_EMAIL=noreply@yourdomain.com

# Federal Register API
FEDERAL_REGISTER_API_BASE_URL=https://www.federalregister.gov/api/v1
FEDERAL_REGISTER_API_KEY=your_api_key_if_required

# Security
NEXTAUTH_SECRET=your_nextauth_secret_key
NEXTAUTH_URL=https://your-production-domain.com

# Analytics (Optional)
NEXT_PUBLIC_GOOGLE_ANALYTICS_ID=GA_MEASUREMENT_ID
VERCEL_ANALYTICS_ID=your_vercel_analytics_id

# Performance & Monitoring
NODE_ENV=production
NEXT_TELEMETRY_DISABLED=1
```

### **Environment Variables Validation**

```bash
# Required Environment Variables Checklist
# Database & Auth
[ ] NEXT_PUBLIC_SUPABASE_URL
[ ] NEXT_PUBLIC_SUPABASE_ANON_KEY
[ ] DATABASE_URL

# AI Providers (at least one)
[ ] OPENAI_API_KEY
[ ] ANTHROPIC_API_KEY

# Production Settings
[ ] NODE_ENV=production
[ ] NEXTAUTH_SECRET
[ ] NEXTAUTH_URL
```

## 🚀 Vercel Deployment (Recommended)

### **Step 1: Initial Setup**

```bash
# 1. Install Vercel CLI
npm install -g vercel

# 2. Login to Vercel
vercel login

# 3. Navigate to project directory
cd eo-digest

# 4. Initialize Vercel project
vercel init
```

### **Step 2: Configure Project Settings**

```bash
# vercel.json
{
  "version": 2,
  "builds": [
    {
      "src": "package.json",
      "use": "@vercel/next"
    }
  ],
  "functions": {
    "app/api/**/*.ts": {
      "maxDuration": 60
    }
  },
  "regions": ["iad1"],
  "github": {
    "silent": true
  },
  "redirects": [
    {
      "source": "/api/health",
      "destination": "/api/health",
      "permanent": false
    }
  ],
  "headers": [
    {
      "source": "/api/(.*)",
      "headers": [
        {
          "key": "Access-Control-Allow-Origin",
          "value": "*"
        },
        {
          "key": "Access-Control-Allow-Methods",
          "value": "GET, POST, PUT, DELETE, OPTIONS"
        }
      ]
    }
  ]
}
```

### **Step 3: Environment Variables Setup**

Configure environment variables in Vercel dashboard:

```bash
# Navigate to Vercel Dashboard
# Project Settings > Environment Variables

# Add Production Variables
NEXT_PUBLIC_SUPABASE_URL=production_value
NEXT_PUBLIC_SUPABASE_ANON_KEY=production_value
DATABASE_URL=production_database_connection
OPENAI_API_KEY=production_openai_key
ANTHROPIC_API_KEY=production_anthropic_key
# ... (add all required variables)
```

### **Step 4: Deploy to Production**

```bash
# Deploy to production
vercel --prod

# Custom domain configuration (optional)
vercel domains add yourdomain.com
vercel domains verify yourdomain.com
```

### **Deployment Checklist**

- [ ] **Environment Variables**: All production variables configured
- [ ] **Database**: Production database setup and migrated
- [ ] **Domain**: Custom domain configured and SSL enabled
- [ ] **Analytics**: Monitoring and analytics enabled
- [ ] **Performance**: Build optimization verified
- [ ] **Security**: Security headers and CORS configured

## 🐳 Docker Deployment (Alternative)

### **Dockerfile Configuration**

```dockerfile
# Dockerfile
FROM node:18-alpine AS base

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Install dependencies based on the preferred package manager
COPY package.json yarn.lock* package-lock.json* pnpm-lock.yaml* ./
RUN \
  if [ -f yarn.lock ]; then yarn --frozen-lockfile; \
  elif [ -f package-lock.json ]; then npm ci; \
  elif [ -f pnpm-lock.yaml ]; then yarn global add pnpm && pnpm i --frozen-lockfile; \
  else echo "Lockfile not found." && exit 1; \
  fi

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate Prisma client
RUN npx prisma generate

# Build the application
ENV NEXT_TELEMETRY_DISABLED 1
RUN npm run build

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production
ENV NEXT_TELEMETRY_DISABLED 1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public

# Set the correct permission for prerender cache
RUN mkdir .next
RUN chown nextjs:nodejs .next

# Automatically leverage output traces to reduce image size
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT 3000
ENV HOSTNAME "0.0.0.0"

CMD ["node", "server.js"]
```

### **Docker Compose Setup**

```yaml
# docker-compose.yml
version: '3.8'

services:
  eo-digest:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - DATABASE_URL=${DATABASE_URL}
      - NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL}
      - NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_ANON_KEY}
      - OPENAI_API_KEY=${OPENAI_API_KEY}
      - ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}
    depends_on:
      - postgres
    networks:
      - eo-digest-network

  postgres:
    image: postgres:15
    environment:
      POSTGRES_DB: eo_digest
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    networks:
      - eo-digest-network

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    networks:
      - eo-digest-network

volumes:
  postgres_data:

networks:
  eo-digest-network:
    driver: bridge
```

### **Docker Deployment Commands**

```bash
# Build and run with Docker Compose
docker-compose up -d

# Scale the application
docker-compose up -d --scale eo-digest=3

# View logs
docker-compose logs -f eo-digest

# Update deployment
docker-compose pull
docker-compose up -d
```

## ☁️ AWS Deployment

### **AWS ECS Deployment**

```yaml
# task-definition.json
{
  "family": "eo-digest",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "1024",
  "memory": "2048",
  "executionRoleArn": "arn:aws:iam::account:role/ecsTaskExecutionRole",
  "taskRoleArn": "arn:aws:iam::account:role/ecsTaskRole",
  "containerDefinitions": [
    {
      "name": "eo-digest",
      "image": "your-account.dkr.ecr.region.amazonaws.com/eo-digest:latest",
      "portMappings": [
        {
          "containerPort": 3000,
          "protocol": "tcp"
        }
      ],
      "environment": [
        {
          "name": "NODE_ENV",
          "value": "production"
        }
      ],
      "secrets": [
        {
          "name": "DATABASE_URL",
          "valueFrom": "arn:aws:secretsmanager:region:account:secret:database-url"
        }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/eo-digest",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      }
    }
  ]
}
```

### **AWS Infrastructure Setup**

```bash
# Create ECS cluster
aws ecs create-cluster --cluster-name eo-digest-cluster

# Create ECR repository
aws ecr create-repository --repository-name eo-digest

# Build and push Docker image
docker build -t eo-digest .
docker tag eo-digest:latest account.dkr.ecr.region.amazonaws.com/eo-digest:latest
docker push account.dkr.ecr.region.amazonaws.com/eo-digest:latest

# Register task definition
aws ecs register-task-definition --cli-input-json file://task-definition.json

# Create ECS service
aws ecs create-service \
  --cluster eo-digest-cluster \
  --service-name eo-digest-service \
  --task-definition eo-digest \
  --desired-count 2 \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[subnet-12345],securityGroups=[sg-12345],assignPublicIp=ENABLED}"
```

## 🗄️ Database Deployment

### **Supabase Production Setup**

```sql
-- Database schema deployment
-- Run these commands in Supabase SQL editor

-- Enable RLS (Row Level Security)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE executive_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE eo_analyses ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Users can view own data" ON users
  FOR ALL USING (auth.uid() = id);

CREATE POLICY "Executive Orders are public" ON executive_orders
  FOR SELECT USING (true);

CREATE POLICY "Users can view own analyses" ON eo_analyses
  FOR ALL USING (auth.uid() = user_id);

-- Create indexes for performance
CREATE INDEX idx_executive_orders_publication_date ON executive_orders(publication_date DESC);
CREATE INDEX idx_eo_analyses_created_at ON eo_analyses(created_at DESC);
CREATE INDEX idx_eo_analyses_executive_order_id ON eo_analyses(executive_order_id);
CREATE INDEX idx_eo_analyses_analysis_type ON eo_analyses(analysis_type);
```

### **Database Migration Commands**

```bash
# Generate Prisma client
npx prisma generate

# Deploy database schema
npx prisma db push

# Seed database with initial data
npx prisma db seed

# Backup database (production)
pg_dump $DATABASE_URL > backup_$(date +%Y%m%d_%H%M%S).sql
```

## 📊 Monitoring & Observability

### **Health Check Endpoint**

```typescript
// app/api/health/route.ts
export async function GET() {
  const checks = {
    database: await checkDatabase(),
    redis: await checkRedis(),
    openai: await checkOpenAI(),
    anthropic: await checkAnthropic(),
    supabase: await checkSupabase()
  }
  
  const healthy = Object.values(checks).every(check => check.status === 'healthy')
  
  return Response.json({
    status: healthy ? 'healthy' : 'unhealthy',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version,
    checks
  }, {
    status: healthy ? 200 : 503
  })
}
```

### **Monitoring Setup**

```bash
# Install monitoring tools
npm install @vercel/analytics @vercel/speed-insights

# Configure Vercel Analytics
# Add to app/layout.tsx
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/next'

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
```

### **Alert Configuration**

```yaml
# .github/workflows/health-check.yml
name: Health Check
on:
  schedule:
    - cron: '*/5 * * * *'  # Every 5 minutes
  workflow_dispatch:

jobs:
  health-check:
    runs-on: ubuntu-latest
    steps:
      - name: Check API Health
        run: |
          response=$(curl -s -o /dev/null -w "%{http_code}" https://your-domain.com/api/health)
          if [ $response -ne 200 ]; then
            echo "Health check failed with status: $response"
            exit 1
          fi
          echo "Health check passed"
```

## 🔧 Maintenance Procedures

### **Regular Maintenance Tasks**

| Task | Frequency | Command | Purpose |
|------|-----------|---------|---------|
| **Database Backup** | Daily | `pg_dump $DATABASE_URL` | Data protection |
| **Log Rotation** | Weekly | Configure log retention | Storage management |
| **Performance Review** | Weekly | Check Vercel Analytics | Optimization |
| **Security Updates** | Monthly | `npm audit && npm update` | Security patches |
| **Dependency Updates** | Monthly | `npm outdated && npm update` | Feature updates |

### **Backup & Recovery**

```bash
# Automated backup script
#!/bin/bash
# backup.sh

DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="eo_digest_backup_$DATE.sql"

# Create database backup
pg_dump $DATABASE_URL > $BACKUP_FILE

# Upload to S3 (optional)
aws s3 cp $BACKUP_FILE s3://your-backup-bucket/database-backups/

# Cleanup old local backups (keep last 7 days)
find . -name "eo_digest_backup_*.sql" -mtime +7 -delete

echo "Backup completed: $BACKUP_FILE"
```

### **Performance Optimization**

```bash
# Database optimization
# Run monthly via cron job

# Analyze database performance
npx prisma db execute --sql="ANALYZE;"

# Update table statistics
npx prisma db execute --sql="VACUUM ANALYZE;"

# Check for slow queries
npx prisma db execute --sql="
  SELECT query, mean_time, calls 
  FROM pg_stat_statements 
  ORDER BY mean_time DESC 
  LIMIT 10;
"
```

## 🚨 Troubleshooting

### **Common Deployment Issues**

| Issue | Cause | Solution |
|-------|-------|----------|
| **Build Failures** | TypeScript errors | Run `npm run type-check` locally |
| **Database Connection** | Invalid connection string | Verify DATABASE_URL format |
| **Environment Variables** | Missing required vars | Check Vercel dashboard settings |
| **API Timeouts** | Long-running functions | Increase function timeout limit |
| **Memory Issues** | Insufficient memory allocation | Upgrade Vercel plan or optimize code |

### **Debugging Commands**

```bash
# Check deployment logs
vercel logs

# Test database connection
npx prisma db ping

# Validate environment variables
node -e "console.log(process.env.DATABASE_URL ? 'DB URL set' : 'DB URL missing')"

# Test API endpoints
curl -X GET "https://your-domain.com/api/health"

# Check build output
npm run build 2>&1 | tee build.log
```

### **Rollback Procedures**

```bash
# Quick rollback to previous deployment
vercel rollback

# Rollback to specific deployment
vercel rollback [DEPLOYMENT_ID]

# Database rollback (if needed)
psql $DATABASE_URL < backup_20240114_120000.sql
```

## 📈 Scaling Considerations

### **Horizontal Scaling**

```mermaid
graph TB
    subgraph "Current Setup"
        VERCEL[Vercel Functions]
        SINGLE_DB[Single Database]
    end
    
    subgraph "Scaled Setup"
        LB[Load Balancer] --> MULTI_VERCEL[Multiple Vercel Functions]
        MULTI_VERCEL --> READ_REPLICA[Database Read Replicas]
        READ_REPLICA --> CACHE[Redis Cache Layer]
    end
    
    VERCEL --> LB
    SINGLE_DB --> READ_REPLICA
```

### **Performance Targets**

| Metric | Current Target | Scaled Target | Implementation |
|--------|----------------|---------------|----------------|
| **Response Time** | < 2s | < 500ms | CDN optimization, caching |
| **Concurrent Users** | 1,000 | 10,000 | Horizontal scaling |
| **Database Queries** | 100 QPS | 1,000 QPS | Read replicas, indexing |
| **AI Analysis Speed** | 30 minutes | 5 minutes | Parallel processing |

---

**This deployment guide provides comprehensive instructions for production deployment across multiple platforms, ensuring reliability, scalability, and maintainability.**
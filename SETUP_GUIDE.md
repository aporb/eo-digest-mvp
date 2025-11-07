# 🚀 EO Digest MVP - Complete Setup Guide

This guide will walk you through setting up the EO Digest MVP application for local development and testing.

---

## 📋 Prerequisites

Before starting, ensure you have:

- **Node.js** version 18.0 or higher ([Download](https://nodejs.org/))
- **npm** or **yarn** package manager
- A **GitHub account** (you already have the repo!)
- A **Supabase account** (free tier available at [supabase.com](https://supabase.com))
- At least **one AI provider API key**:
  - **OpenAI** ([platform.openai.com](https://platform.openai.com)) - Recommended
  - **Anthropic** ([console.anthropic.com](https://console.anthropic.com)) - Alternative/Additional

---

## 🎯 Setup Overview

```mermaid
graph TD
    A[Clone Repository] --> B[Install Dependencies]
    B --> C[Create Supabase Project]
    C --> D[Get API Keys]
    D --> E[Configure Environment Variables]
    E --> F[Setup Database]
    F --> G[Run Development Server]
    G --> H[Test Application]
```

---

## Step 1: Clone Repository & Install Dependencies

### 1.1 Clone the Repository

```bash
# Clone your repository
git clone https://github.com/aporb/eo-digest-mvp.git
cd eo-digest-mvp
```

### 1.2 Install Dependencies

```bash
# Install all project dependencies
npm install

# This will take a few minutes on first install
```

**Expected Output:**
```
added 1234 packages in 45s
```

---

## Step 2: Configure Supabase Database

### 2.1 Create a Supabase Project

1. **Go to** [supabase.com](https://supabase.com) and sign up/login
2. **Click** "New Project"
3. **Fill in project details:**
   - **Project Name**: `eo-digest-mvp` (or your preferred name)
   - **Database Password**: Choose a strong password (save this!)
   - **Region**: Select closest to your location
   - **Pricing Plan**: Select "Free" tier

4. **Wait** 2-3 minutes for project initialization

### 2.2 Get Supabase Credentials

Once your project is ready:

1. **Go to** Project Settings → API
2. **Copy the following values:**

   - **Project URL** (looks like: `https://xxxxx.supabase.co`)
   - **anon/public key** (starts with `eyJhbGc...`)
   - **service_role key** (starts with `eyJhbGc...`)

3. **Go to** Project Settings → Database
4. **Copy the Connection String:**
   - Under "Connection String" → "URI"
   - Format: `postgresql://postgres:[YOUR-PASSWORD]@db.xxxxx.supabase.co:5432/postgres`
   - Replace `[YOUR-PASSWORD]` with your actual database password

**📝 Keep these credentials handy - you'll need them in Step 4!**

---

## Step 3: Get AI Provider API Keys

You need **at least one** AI provider API key. Both are recommended for the best experience.

### 3.1 OpenAI API Key (Recommended)

1. **Go to** [platform.openai.com](https://platform.openai.com)
2. **Sign up** or **log in** to your account
3. **Navigate to** API Keys section (or go to [platform.openai.com/api-keys](https://platform.openai.com/api-keys))
4. **Click** "Create new secret key"
5. **Name it** "EO Digest MVP"
6. **Copy the key** (starts with `sk-...`)
   - ⚠️ **IMPORTANT**: Save this immediately - you won't be able to see it again!

**💰 Pricing Note:**
- OpenAI requires a paid account with credits
- Estimated cost for testing: $1-5
- Models used: GPT-4o ($0.03/1K input tokens), GPT-4o-mini ($0.0015/1K input tokens)

### 3.2 Anthropic API Key (Alternative/Additional)

1. **Go to** [console.anthropic.com](https://console.anthropic.com)
2. **Sign up** or **log in** to your account
3. **Navigate to** API Keys section
4. **Click** "Create Key"
5. **Name it** "EO Digest MVP"
6. **Copy the key** (starts with `sk-ant-...`)

**💰 Pricing Note:**
- Anthropic requires credits purchase
- Estimated cost for testing: $1-5
- Models used: Claude Sonnet ($0.03/1K input tokens), Claude Haiku ($0.0025/1K input tokens)

---

## Step 4: Set Up Environment Variables

### 4.1 Create Environment File

```bash
# Create .env.local from the example template
cp .env.example .env.local
```

### 4.2 Configure Required Variables

Open `.env.local` in your text editor and configure the following:

#### **🔴 REQUIRED - Database Configuration**

```bash
# Replace with YOUR Supabase credentials from Step 2.2
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# Replace with YOUR database connection string from Step 2.2
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@db.xxxxx.supabase.co:5432/postgres
```

#### **🔴 REQUIRED - AI Provider Keys**

```bash
# Add at least ONE of these (both recommended)
OPENAI_API_KEY=sk-your_openai_api_key_here
ANTHROPIC_API_KEY=sk-ant-your_anthropic_api_key_here
```

#### **🟡 RECOMMENDED - Authentication**

```bash
# Generate a random secret for NextAuth
NEXTAUTH_SECRET=your_random_32_character_secret_here
NEXTAUTH_URL=http://localhost:3000
```

**💡 Generate a secure secret:**
```bash
# Run this in terminal to generate a random secret
openssl rand -base64 32
```

#### **🟢 OPTIONAL - Additional Features**

```bash
# Email notifications (optional - for production)
RESEND_API_KEY=re_your_resend_api_key_here
FROM_EMAIL=noreply@eo-digest.com

# Redis caching (optional - improves performance)
REDIS_URL=your_redis_url_here

# Feature flags
NEXT_PUBLIC_ENABLE_ANALYTICS=true
NEXT_PUBLIC_ENABLE_REAL_TIME_UPDATES=true
NEXT_PUBLIC_ENABLE_SUBSCRIPTION_TIERS=false

# Environment settings
NODE_ENV=development
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 4.3 Verify Your Configuration

Your `.env.local` file should look similar to this:

```bash
# ✅ REQUIRED - Must be configured
NEXT_PUBLIC_SUPABASE_URL=https://abcdefghijklmn.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
DATABASE_URL=postgresql://postgres:myPassword123@db.abcdefgh.supabase.co:5432/postgres

OPENAI_API_KEY=sk-proj-abc123def456...
ANTHROPIC_API_KEY=sk-ant-api03-xyz789...

NEXTAUTH_SECRET=a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6
NEXTAUTH_URL=http://localhost:3000

# ⚙️ Optional settings
NODE_ENV=development
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_ENABLE_ANALYTICS=false
```

---

## Step 5: Setup Database Schema

### 5.1 Generate Prisma Client

```bash
# Generate Prisma client from schema
npx prisma generate
```

**Expected Output:**
```
✔ Generated Prisma Client
```

### 5.2 Push Database Schema

```bash
# Push schema to Supabase database
npx prisma db push
```

**Expected Output:**
```
The database is now in sync with the Prisma schema.

✔ Generated Prisma Client
```

### 5.3 Verify Database Setup (Optional)

```bash
# Open Prisma Studio to view your database
npx prisma studio
```

This opens a browser at `http://localhost:5555` where you can see your database tables:
- ✅ `executive_orders`
- ✅ `eo_analyses`
- ✅ `eo_sections`
- ✅ `users`
- ✅ `subscriptions`
- ✅ `email_deliveries`
- ✅ `performance_metrics`
- ✅ `content_analytics`

---

## Step 6: Run the Development Server

### 6.1 Start the Server

```bash
# Start the Next.js development server
npm run dev
```

**Expected Output:**
```
  ▲ Next.js 15.1.8
  - Local:        http://localhost:3000
  - Environments: .env.local

✓ Ready in 2.5s
```

### 6.2 Access the Application

Open your browser and navigate to:

**🌐 [http://localhost:3000](http://localhost:3000)**

You should see the EO Digest homepage!

---

## Step 7: Test the Application

### 7.1 Basic Functionality Tests

#### Test 1: Homepage Loads
- ✅ Visit `http://localhost:3000`
- ✅ Verify the page loads without errors
- ✅ Check browser console for any errors (F12 → Console)

#### Test 2: Authentication Pages
- ✅ Visit `http://localhost:3000/auth/signin`
- ✅ Visit `http://localhost:3000/auth/signup`
- ✅ Verify forms display correctly

#### Test 3: Dashboard Access
- ✅ Visit `http://localhost:3000/dashboard`
- ✅ Should redirect to signin if not authenticated

#### Test 4: API Health Check
```bash
# Test API health endpoint
curl http://localhost:3000/api/health
```

**Expected Response:**
```json
{
  "status": "ok",
  "timestamp": "2025-01-06T...",
  "services": {
    "database": "ok",
    "ai_providers": "ok"
  }
}
```

### 7.2 Run Automated Tests

```bash
# Run the test suite (will have some failures without full setup)
npm run test

# Run specific test categories
npm run test:integration     # Integration tests
npm run test:coverage        # With coverage report
```

**Note:** Some tests may fail if optional services (Redis, email) aren't configured. This is expected.

---

## 🎉 Success Checklist

Congratulations! If you've completed all steps, you should have:

- ✅ Repository cloned and dependencies installed
- ✅ Supabase project created and configured
- ✅ API keys obtained (OpenAI and/or Anthropic)
- ✅ Environment variables configured in `.env.local`
- ✅ Database schema deployed to Supabase
- ✅ Development server running at `http://localhost:3000`
- ✅ Basic functionality tests passing

---

## 🔧 Troubleshooting

### Problem: "No AI providers could be initialized"

**Solution:**
- Verify `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` is set in `.env.local`
- Ensure the API key is valid and has sufficient credits
- Check for typos in the environment variable names

### Problem: "Database connection failed"

**Solution:**
- Verify `DATABASE_URL` is correctly formatted
- Check your Supabase project is running (green status in Supabase dashboard)
- Ensure password in connection string is correct
- Try running `npx prisma db push` again

### Problem: "Port 3000 already in use"

**Solution:**
```bash
# Option 1: Kill the process using port 3000
lsof -ti:3000 | xargs kill -9

# Option 2: Use a different port
PORT=3001 npm run dev
```

### Problem: "Module not found" errors

**Solution:**
```bash
# Clear node_modules and reinstall
rm -rf node_modules package-lock.json
npm install
```

### Problem: Prisma Client errors

**Solution:**
```bash
# Regenerate Prisma Client
npx prisma generate

# Reset and push schema again
npx prisma db push --force-reset
```

---

## 📚 Next Steps

Now that your environment is set up, you can:

1. **Create Test Data**
   - Use the Federal Register API to ingest Executive Orders
   - Visit `/api/ingestion/federal-register` to trigger ingestion

2. **Test AI Analysis**
   - Navigate to an Executive Order
   - Click "Analyze" to test AI analysis pipeline

3. **Customize Configuration**
   - Adjust AI model preferences in `lib/ai/config.ts`
   - Modify analysis prompts in `lib/ai/prompt-engine.ts`

4. **Review Documentation**
   - Read `README.md` for project overview
   - Check `API_INTEGRATION_IMPLEMENTATION.md` for API details
   - Review `ANALYSIS_ENGINE_IMPLEMENTATION.md` for AI system details

5. **Deploy to Production**
   - Follow deployment guide in `README.md`
   - Configure production environment variables in Vercel

---

## 🆘 Getting Help

If you encounter issues not covered in this guide:

1. **Check Application Logs**
   ```bash
   # View server logs in terminal where npm run dev is running
   ```

2. **Check Browser Console**
   - Open DevTools (F12) → Console tab
   - Look for error messages

3. **Review Documentation**
   - `README.md` - Project overview
   - `PROGRESS.md` - Implementation status
   - API documentation files

4. **GitHub Issues**
   - Check existing issues: [github.com/aporb/eo-digest-mvp/issues](https://github.com/aporb/eo-digest-mvp/issues)
   - Create a new issue with detailed error information

---

## 📝 Environment Variables Reference

### Complete Variable List

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ Yes | Supabase project URL | `https://xxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ Yes | Supabase anonymous key | `eyJhbG...` |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ Yes | Supabase service role key | `eyJhbG...` |
| `DATABASE_URL` | ✅ Yes | PostgreSQL connection string | `postgresql://postgres:...` |
| `OPENAI_API_KEY` | ⚠️ One required | OpenAI API key | `sk-proj-...` |
| `ANTHROPIC_API_KEY` | ⚠️ One required | Anthropic API key | `sk-ant-...` |
| `NEXTAUTH_SECRET` | ✅ Yes | NextAuth secret (32+ chars) | Random string |
| `NEXTAUTH_URL` | ✅ Yes | Application URL | `http://localhost:3000` |
| `RESEND_API_KEY` | ⭕ Optional | Email service API key | `re_...` |
| `FROM_EMAIL` | ⭕ Optional | Sender email address | `noreply@...` |
| `REDIS_URL` | ⭕ Optional | Redis connection string | `redis://...` |
| `NODE_ENV` | ⭕ Optional | Environment mode | `development` |
| `NEXT_PUBLIC_APP_URL` | ⭕ Optional | Public app URL | `http://localhost:3000` |

---

## 🔒 Security Notes

- **Never commit `.env.local`** - It's already in `.gitignore`
- **Keep API keys secret** - Don't share them publicly
- **Use different keys for production** - Never use development keys in production
- **Rotate keys regularly** - Especially if accidentally exposed
- **Use service role key carefully** - It has admin privileges

---

**🎊 You're all set! Happy coding with EO Digest MVP!**

For questions or contributions, visit: [github.com/aporb/eo-digest-mvp](https://github.com/aporb/eo-digest-mvp)

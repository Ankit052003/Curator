# Task Management System

A full-stack task manager built with Next.js + Express + Prisma + PostgreSQL.

## Overview

This project includes:

- a frontend web app for authentication and task management
- a backend REST API with JWT auth
- a PostgreSQL database managed through Prisma

## Tech Stack

- Frontend: Next.js 16, React 19, TypeScript
- Backend: Express 5, TypeScript
- Database: PostgreSQL, Prisma ORM
- Authentication: JWT access token + refresh token

## Features

- Register, login, logout, refresh token flow
- Forgot password/reset password flow
- Task dashboard with:
  - create
  - edit
  - delete
  - toggle complete
  - bulk mark complete
  - search, filter, pagination
- Account settings page
- Dark mode preference support
- Responsive UI for desktop/tablet/mobile

## Folder Structure

```text
backend/
  src/
    controllers/
    middleware/
    prisma/
    routes/
    utils/
frontend/
  src/
    app/
    components/
    context/
    lib/
```

## Environment Variables

### Backend (`backend/.env`)

```env
DATABASE_URL=postgresql://...
DIRECT_URL=postgresql://...
ACCESS_SECRET=your_access_secret
REFRESH_SECRET=your_refresh_secret
PORT=5000
```

### Frontend (`frontend/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_GOOGLE_SIGNIN_URL=https://accounts.google.com/signin/v2/identifier
```

## Local Setup

## 1. Backend

```bash
cd backend
npm install
npm run prisma:generate
npx prisma db push
npm run dev
```

Backend default URL: `http://localhost:5000`

## 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend default URL: `http://localhost:3000`

## Build and Production Run

### Backend

```bash
cd backend
npm run build
npm start
```

### Frontend

```bash
cd frontend
npm run lint
npm run build
npm start
```

## API Routes

Base URL: `http://localhost:5000`

### Auth

- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `POST /auth/forgot-password`

### Tasks (Protected: Bearer token required)

- `GET /tasks`
- `GET /tasks/summary`
- `GET /tasks/:id`
- `POST /tasks`
- `PATCH /tasks/:id`
- `PATCH /tasks/:id/toggle`
- `PATCH /tasks/mark-completed`
- `DELETE /tasks/:id`

## App Routes (Frontend)

- `/` -> redirects to `/login`
- `/login`
- `/register`
- `/forgot-password`
- `/dashboard`
- `/dashboard/settings`

## Performance Notes

- Frontend API layer includes short-lived caching for task list and summary fetches
- Task/query paths are indexed in Prisma schema for faster filtering and sorting
- Backend task listing optimizes metadata count queries

## Hosting Checklist

1. Set backend and frontend environment variables on your platform.
2. Ensure the backend can connect to PostgreSQL.
3. Run Prisma generate + schema sync/migrations during backend deploy.
4. Build both frontend and backend in CI/CD.
5. Set `NEXT_PUBLIC_API_URL` to deployed backend URL.

## Troubleshooting

- `401 Unauthorized`: token expired/invalid, login again or refresh.
- Frontend API connection errors: verify backend is running and `NEXT_PUBLIC_API_URL` is correct.
- Prisma `EPERM` on Windows: stop running Node processes and retry Prisma generate.
- Hydration mismatch: hard refresh and disable DOM-modifying browser extensions.

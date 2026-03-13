# Google Docs Clone

A full-featured, single-user web-based rich text editor built with React, TipTap, and Node.js.

## Quick Start

### Prerequisites
- Node.js 18+
- Docker (for PostgreSQL)

### 1. Start the database

```bash
docker-compose up -d
```

### 2. Set up the server

```bash
cd server
npm install
cp .env .env.local  # Edit if needed
npx prisma db push
npm run dev
```

### 3. Start the client

```bash
cd client
npm install
npm run dev
```

Open http://localhost:3000 in your browser.

### 4. Create an account

Register at `/register`, then log in. Create your first document from the dashboard.

## Features

- **Rich text editing** — Bold, italic, underline, strikethrough, font family, font size, text color, highlight
- **Block types** — Headings (H1-H6), paragraphs, bullet/numbered/task lists, blockquotes, code blocks
- **Tables** — Insert, resize, add/remove rows and columns
- **Images** — Upload or paste, drag and drop
- **Links** — Insert and edit hyperlinks
- **Find & Replace** — Search within document, replace one or all matches
- **Comments** — Inline comment threads with replies, resolve/reopen
- **Version History** — Auto-save versions, name versions, restore previous versions
- **Export** — PDF, DOCX, and HTML export
- **Document management** — Dashboard with search, trash/restore, permanent delete
- **Sharing** — Private, view-only, or editable via link
- **Auto-save** — Debounced save every 2 seconds of inactivity
- **Page view** — A4/Letter-style page layout with margins
- **Word/character count** — Status bar with live counts
- **Keyboard shortcuts** — Standard formatting shortcuts (Ctrl+B, Ctrl+I, etc.)

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, TipTap (ProseMirror), Tailwind CSS, Zustand
- **Backend:** Node.js, Express, Prisma ORM, PostgreSQL
- **Auth:** JWT + bcrypt

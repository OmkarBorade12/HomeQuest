# HomeQuest - Real Estate System

A futuristic, modern, and realistic real estate platform built with a **Vanilla** tech stack (HTML/CSS/JS + Node.js/Express + SQLite).

## Features
- **Modern UI**: Glassmorphism, Neon accents, Smooth animations (Scroll Reveal, Hover effects).
- **Role-Based Access**:
  - **Visitor**: Search properties, View details, Schedule visits.
  - **Agent**: Manage listings, View leads, Manage scheduled visit status.
  - **Admin**: Full system oversight (seeded automatically).
- **Real-Time Data**: SQLite database for persistent storage of users, properties, and visits.
- **Search & Filter**: Find properties by location, type, or price.

## Setup & Run
1.  **Install Dependencies** (if not done):
    ```bash
    npm install
    ```
2.  **Start Server**:
    ```bash
    npm start
    ```
3.  **Access App**:
    Open [http://localhost:3000](http://localhost:3000) in your browser.

## Credentials
### Admin (Pre-seeded)
- **Email**: `admin@homequest.com`
- **Password**: `admin123`

### Agent / Visitor
- Register a new account via the UI. Select "Real Estate Agent" or "Property Seeker" during sign-up.

## Project Structure
- `client/`: Frontend (HTML, CSS, JS).
- `server/`: Backend (Node.js, Express APIs).
- `database/`: SQLite database file.

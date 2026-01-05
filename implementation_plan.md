# Implementation Plan - HomeQuest (Vanilla Version)

This plan outlines the development of the HomeQuest Real Estate Search & Visit Scheduling System using a **Vanilla Tech Stack** (HTML/CSS/JS + Node/Express) as requested, replacing the React constraint to strictly follow the "Vanilla version" instruction. We will use **SQLite** instead of MySQL to ensure the software is immediately runnable without requiring a complex database server installation.

## 1. Project Initialization
- [ ] Initialize Node.js project (`package.json`).
- [ ] Install dependencies: `express`, `sqlite3`, `bcrypt`, `jsonwebtoken`, `cors`, `multer` (for images), `body-parser`.
- [ ] Create folder structure:
  - `server/`: Backend code.
  - `client/`: Frontend code (publicly served).
  - `database/`: SQLite database file.

## 2. Backend Development (Node.js + Express + SQLite)
- [ ] **Database Setup (`server/db.js`)**:
  - Initialize SQLite database.
  - Create Tables:
    - `users` (id, name, email, password, role: 'visitor'/'agent'/'admin').
    - `properties` (id, title, description, price, location, agent_id, image_url, status).
    - `visits` (id, property_id, visitor_id, date, time, status).
    - `leads` (id, agent_id, visitor_name, message).
- [ ] **API Routes**:
  - `POST /api/auth/register`: Register new users.
  - `POST /api/auth/login`: Login and return JWT.
  - `GET /api/properties`: Fetch properties (with filters).
  - `GET /api/properties/:id`: Get property details.
  - `POST /api/properties`: Add property (Agent/Admin).
  - `POST /api/visits`: Schedule a visit.
  - `GET /api/visits`: Get visits (filtered by user role).
  - `POST /api/upload`: Handle image uploads.

## 3. Frontend Development (Vanilla HTML/CSS/JS)
- [ ] **Design System (`client/css/style.css`)**:
  - Modern "Futuristic" theme: Dark mode, neon accents, glassmorphism.
  - CSS Variables for colors, fonts.
  - Animations: Fade-in, Slide-up, Hover effects.
- [ ] **Core Pages**:
  - `index.html`: Landing page, Hero section with video/animation, Search bar, Featured Properties.
  - `login.html` & `register.html`: Auth forms with glass effect.
  - `property.html`: Detailed view of a property with "Schedule Visit" button.
  - `dashboard.html`:
    - **Visitor View**: My scheduled visits.
    - **Agent View**: My listings, Leads, Scheduled visits.
    - **Admin View**: Manage users and all properties.
- [ ] **JavaScript Logic (`client/js/app.js`)**:
  - Fetch API wrappers for backend communication.
  - Dynamic DOM manipulation to render properties and scheduled visits.
  - JWT storage in `localStorage` and header injection.

## 4. Polishing & Animations
- [ ] Implement Scroll Reveal animations (elements fade in as you scroll).
- [ ] Add Hover effects on Property Cards (zoom/glow).
- [ ] Ensure Responsive Design for mobile/tablet.

## 5. Final Verification
- [ ] Verify full flow: Register -> Login -> Search -> View Property -> Schedule Visit -> Agent Dashboard Check.

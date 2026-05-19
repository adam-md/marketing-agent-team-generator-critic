# Simplai Project Changelog (May 15 - May 18, 2026)

This document details all the architectural, backend, frontend, design, and branding changes applied to the **Simplai** (formerly Marketing Agent) project from Friday, May 15, to Monday, May 18, 2026.

---

## 🚀 Backend & API Consolidation (Friday, May 15)
To streamline the backend service architecture and improve performance, the individual API routes were consolidated.
*   **Consolidated API Router (`api.py`)**: Merged `backend/app/routers/campaigns.py`, `backend/app/routers/documents.py`, and `backend/app/routers/v2_campaigns.py` into a single, unified backend router file: `backend/app/routers/api.py`.
*   **Unified Prefixing**: Updated `backend/app/main.py` to mount the consolidated router under a global `/api` prefix, tidily grouping endpoint pathways.
*   **Frontend Library Sync**: Rewrote all Axios utility methods in `frontend/src/lib/api.ts` to direct requests through the new `/api` routes (e.g. `/api/v1/campaigns`, `/api/documents`, `/api/v2/campaigns`, `/api/chat`).
*   **Permissive CORS**: Updated `backend/app/main.py` to allow all origins (`allow_origins=["*"]`) and added request logging middleware to systematically prevent CORS preflight and pre-transform compilation issues.

---

## 🎨 Frontend Framework & Clean-up (Friday, May 15)
The client-side interface was transitioned to a modern, fully-responsive dashboard template.
*   **Simplai Bootstrap Template Migration**: Archived the legacy Tailwind/TypeScript setup (`frontend_old`) and migrated to the customized React-Bootstrap (JSX) template from `frontend2/classic`.
*   **Bloat Scrubbing**: Streamlined the repository structure by deleting dozens of unused placeholder views (Blog, Scrumboard, Invoices, FileManager, Calendar, ChatPopup) and dashboard widgets. Only the active view structures remain: `Dashboard`, `Campaigns`, `PostReview`, `Knowledge`, and `AgentChat`.
*   **Live Dashboard**: Replaced the generic visual placeholders in `frontend/src/views/Dashboard/index.jsx` with a dynamic `CampaignTable.jsx` component that retrieves and updates live campaign data directly from the backend.

---

## 🔐 Auth Integration & Clean Navbar (Friday, May 15)
*   **Supabase Auth Integration**: Created `frontend/src/components/AuthProvider.jsx` to handle global user sessions, and modified `AppRoutes.jsx` to enforce token-checking (redirecting unauthenticated requests to `/auth/login`).
*   **Authentication Forms**: Configured `frontend/src/views/Authentication/LogIn/Login/Login.jsx` to perform real-time verification via Supabase credentials, handling error/loading states cleanly.
*   **Navbar & Redux Scrubbing**: Completely removed the Inbox and Notifications dropdown menus from `frontend/src/layout/Header/TopNav.jsx` to clear visual clutter, and scrubbed the `Email` state reducer from Redux.

---

## 💬 Chat View & Llama Regeneration (Friday, May 15)
*   **Advanced Conversation View**: Upgraded `frontend/src/views/AgentChat/index.jsx` to support thread history sidebar navigation, AI model selectors (Gemini vs Llama), and Tavily Web Search toggles.
*   **Document Uploads (Paperclip)**: Added a context-indexing file upload pipeline. Users can upload PDFs and TXT files directly to their active conversation thread.
*   **UX Enhancements**: Handled double-wrapping layout bugs and optimized bubble positioning. Added extensive JSDoc code documentation to enable seamless manual edits.
*   **Llama Regeneration**: Enabled passing a specific provider query (`?provider=groq`) inside `PostReview/index.jsx` to process post regenerations using the Llama 3 70B model, accompanied by smooth, optimistic deletion animations.

---

## 🏷️ Rebranding to "Simplai" (Monday, May 18)
*   **New Brand Logo**: Replaced the default Simplai/Hencework logos inside `frontend/src/layout/Sidebar/SidebarHeader.jsx` with the custom `simplai` SVG assets (`Fichier 9` and `Fichier 10`).
*   **Comfortaa Google Font**: Integrated the **Comfortaa** font stylesheet globally within `index.html`. Applied it to the brand header text next to the SVG icon in both light and dark themes.
*   **Collapsible Responsive Sidebar**: Fixed CSS class mappings on the "simplai" brand text (`className="brand-img"`) to ensure that only the SVG icon remains visible when the sidebar is collapsed.
*   **Promotional Element Removal**: Deleted the "Quickly build applications" marketing card from the bottom of the navigation sidebar in `frontend/src/layout/Sidebar/Sidebar.jsx`.
*   **Clean Profile Sub-menu**: Scrubbed unused settings, help, and sub-account selectors from the user dropdown in `frontend/src/layout/Header/TopNav.jsx`, substituting a dynamic hook that imports the active user's actual name, email, and letter initials directly from Supabase session state.
*   **Removed Navbar Search Bar**: Extracted the search input field, mobile search dropdown modal, SimpleBar lists, search button, and unnecessary motion-animation libraries from the TopNav layout header to keep the top navbar clean and focused.
*   **New Favicon**: Copied the SVG logo to `public/favicon.svg` and adjusted `index.html` to render the correct "Simplai" branding in browser tabs.

---

## 🎨 Unified Brand Theme Colors (Monday, May 18)
*   **Brand Dark Colors**: Rewrote the core Bootstrap variables under `[data-bs-theme=dark]` in `frontend/src/styles/scss/variables.scss` to convert neutral grays into highly premium, deep-teal hues matching the logo:
    *   **Primary BG** (`--bs-body-bg`, `--hk-bg-primary`): `#0B1618`
    *   **Secondary BG** (`--bs-secondary-bg`, `--hk-bg-secondary`): `#162A2E`
    *   **Borders** (`--bs-border-color`, `--hk-border-primary`): `#1B3439`
    *   **Hover states**: `#112124`
*   **Agent Chat Match**: Synced the custom dark-mode slate elements within `frontend/src/views/AgentChat/index.jsx` with the rest of the application's unified dark-teal branding.

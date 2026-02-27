# JBILMO BHARAT TENDER 🇮🇳
### Indian PSU Procurement Intelligence Platform

A lightweight, production-ready web platform that fetches and displays **live tender data from official Indian PSU websites** using AI-based HTML extraction via Netlify Serverless Functions.

---

## 🗂 Project Structure

```
jbilmo-bharat-tender/
├── index.html                       # Entry point (redirects to login)
├── login.html                       # Login page
├── dashboard.html                   # Main dashboard
├── js/
│   └── dashboard.js                 # Dashboard logic, filters, auto-refresh
├── assets/
│   └── logo.svg                     # JBILMO BHARAT TENDER logo
├── netlify/
│   └── functions/
│       └── fetch-tenders.js         # Serverless function – PSU data fetch
├── netlify.toml                     # Netlify build config
├── package.json
└── README.md
```

---

## 🔐 Login Credentials

| Field    | Value       |
|----------|-------------|
| Username | `Anshuman`  |
| Password | `jbil@1234` |

---

## 🚀 Deployment Guide

### Step 1 – Install Required Tools

**Install Node.js** (v18 or higher):
- Download from: https://nodejs.org/en/download

**Install Git:**
- Download from: https://git-scm.com/downloads

**Verify installation:**
```bash
node --version    # Should show v18.x.x or higher
git --version     # Should show git version 2.x.x
```

---

### Step 2 – Create GitHub Repository

1. Go to https://github.com and sign in (or create a free account)

2. Click **"New"** to create a repository:
   - Repository name: `jbilmo-bharat-tender`
   - Visibility: **Public** (required for free Netlify)
   - Click **"Create repository"**

3. On your computer, open terminal/command prompt:

```bash
# Navigate to where you saved the project files
cd path/to/jbilmo-bharat-tender

# Initialize git
git init

# Add all files
git add .

# Commit
git commit -m "Initial commit – JBILMO BHARAT TENDER v1.0"

# Add GitHub as remote (replace YOUR_USERNAME)
git remote add origin https://github.com/YOUR_USERNAME/jbilmo-bharat-tender.git

# Push to GitHub
git push -u origin main
```

---

### Step 3 – Deploy on Netlify

1. Go to https://netlify.com and click **"Sign up"** (free)
   - Sign in with your GitHub account

2. From Netlify dashboard, click **"Add new site"** → **"Import an existing project"**

3. Choose **"Deploy with GitHub"**

4. Select your repository: `jbilmo-bharat-tender`

5. Configure build settings:
   - **Branch to deploy:** `main`
   - **Build command:** *(leave blank)*
   - **Publish directory:** `.`  *(single dot = root)*
   - **Functions directory:** `netlify/functions`

6. Click **"Deploy site"**

7. Netlify will give you a URL like: `https://random-name-123456.netlify.app`

---

### Step 4 – Test the Serverless Function

After deployment, verify the function works:

```
https://your-site.netlify.app/.netlify/functions/fetch-tenders
```

You should see a JSON response with tender data. If you see errors, check the Netlify Function logs in your dashboard under **Functions** tab.

---

### Step 5 – Test Full Application

1. Visit: `https://your-site.netlify.app`
2. You'll be redirected to the login page
3. Login with: `Anshuman` / `jbil@1234`
4. The dashboard loads and fetches live PSU data
5. Auto-refresh triggers every 6 hours

---

### Step 6 – (Optional) Custom Domain

In Netlify → Site settings → Domain management → Add custom domain.

---

## 🔧 Local Development

```bash
# Install Netlify CLI globally
npm install -g netlify-cli

# Install project dependencies
npm install

# Run locally (simulates Netlify environment including functions)
netlify dev

# Open browser at: http://localhost:8888
```

---

## 🤖 AI Retrieval System Explained

Instead of paid APIs like Firecrawl or ScrapingBee, this platform uses:

### Rule-Based NLP Extraction
1. **HTTP Fetch** – The serverless function makes direct HTTP requests to PSU websites
2. **HTML Parsing** – Raw HTML is parsed using regex and string matching
3. **Table Extraction** – `<table>` rows are extracted and cells are mapped to tender fields
4. **List Extraction** – For portals using `<li>` items, tender links are extracted
5. **Field Detection** – Pattern matching extracts dates, monetary values, and status

### Why No Selenium/Puppeteer?
Netlify Free Plan functions run in a sandboxed environment with:
- 10 second timeout
- ~50MB memory limit
- No browser runtime available

Lightweight HTTP + parsing is the correct approach for serverless deployment.

---

## ➕ Adding More PSU Sources

To add a new PSU portal, edit `netlify/functions/fetch-tenders.js`:

### Step 1 – Add to PSU_SOURCES array:
```javascript
{
  name: 'Coal India Limited',
  url: 'https://www.coalindia.in/en-us/tenders.aspx',
  color: '#4A0080',
  sourceUrl: 'https://www.coalindia.in',
  parser: parseCoalIndia,
},
```

### Step 2 – Write a parser function:
```javascript
async function parseCoalIndia(html, source) {
  const tenders = [];
  const rows = extractTableRows(html);
  for (const row of rows) {
    if (row.length < 3) continue;
    tenders.push({
      tenderId: row[0] || 'CIL-' + Math.random().toString(36).slice(2,6).toUpperCase(),
      title: row[1] || 'Coal India Tender',
      organization: 'Coal India Limited',
      value: extractValue(row.join(' ')) || '—',
      openDate: extractDate(row[2] || ''),
      closeDate: extractDate(row[3] || ''),
      status: detectStatus(row.join(' ')),
      winner: null,
      link: source.sourceUrl,
    });
    if (tenders.length >= 10) break;
  }
  return tenders;
}
```

### Common PSU Portals to Add:
| PSU | URL |
|-----|-----|
| Coal India | https://www.coalindia.in |
| SAIL | https://www.sail.co.in |
| GAIL | https://www.gail.nic.in |
| NHPC | https://www.nhpcindia.com |
| Power Grid | https://www.powergridindia.com |
| HAL | https://hal-india.co.in |
| BEL | https://bel-india.in |
| GeM Portal | https://gem.gov.in |

---

## 🛠 Troubleshooting

### "No tenders found" or all sources show ⚠ unavailable
**Cause:** PSU websites changed their HTML structure or are blocking requests.
**Fix:**
1. Check Netlify Function logs (Dashboard → Functions tab)
2. Visit the PSU website directly to check if it's online
3. Update the parser function for that source
4. Consider using the official API if available (some PSUs offer XML/JSON feeds)

### Login not working
**Fix:** Ensure you're using `Anshuman` (capital A) and `jbil@1234` exactly.

### Function timeout error
**Cause:** PSU website is slow to respond.
**Fix:** The function has individual source timeouts of 8 seconds. If all sources are slow, increase in fetch-tenders.js or reduce the number of sources called simultaneously.

### CORS errors in browser console
**Fix:** The function already sets `Access-Control-Allow-Origin: *`. If you see CORS errors, ensure the function URL is correct: `/.netlify/functions/fetch-tenders`

### Netlify deploy fails
**Cause:** Syntax error in fetch-tenders.js.
**Fix:** 
```bash
node --check netlify/functions/fetch-tenders.js
```
Fix any syntax errors shown, then re-push to GitHub.

---

## 📋 Features

- ✅ Live data from 5+ PSU portals
- ✅ Rule-based AI NLP extraction (no paid APIs)
- ✅ Auto-refresh every 6 hours
- ✅ Status filtering (Open / Closed / Awarded)
- ✅ Search across all tenders
- ✅ Color-coded status badges
- ✅ Winner details display (when available)
- ✅ Source links to official portals
- ✅ Responsive design (mobile + desktop)
- ✅ Tricolor government theme
- ✅ Netlify Free Plan compatible

---

## 📄 License

MIT License – Free to use and extend.

---

*JBILMO BHARAT TENDER v1.0 | Not affiliated with Government of India*

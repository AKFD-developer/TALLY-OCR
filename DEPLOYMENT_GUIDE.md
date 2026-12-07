# Deploying AKFD Tally ERP Suite

## Option 1: Vercel (Frontend) + Render (Backend) + Windows Tally Tunnel (Recommended for Cloud Testing)

### Step 1: Push `TALLY` folder to GitHub
Push `/Users/pranavkhandelwal/Projects/AKFD/TALLY` to a GitHub repository.

### Step 2: Deploy Backend on Render
1. Go to [dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint** (or **Web Service**).
2. Connect your GitHub repo (`render.yaml` is already included!).
   - If creating manually as a **Web Service**:
     - **Root Directory**: `backend`
     - **Build Command**: `pip install -r requirements.txt`
     - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
     - **Environment Variables**: `CORS_ORIGINS=*`, `TALLY_COMPANY=AKFD JOB WORK`, `GEMINI_API_KEY=<optional>`
3. Copy your Render URL, e.g. `https://akfd-tally-backend.onrender.com`.

### Step 3: Deploy Frontend on Vercel
1. Go to [vercel.com/new](https://vercel.com/new) and import the same GitHub repo.
2. Set **Root Directory** to `frontend`.
3. Add **Environment Variable**:
   - `NEXT_PUBLIC_API_URL` = `https://akfd-tally-backend.onrender.com` (your Render URL, no trailing slash).
4. Click **Deploy**.

### Step 4: Expose Tally (Port 9000) from the Windows PC
On the Windows PC where Tally Prime is running on port `9000`:
1. Enable Tally XML Server (`F1` → **Settings** → **Connectivity** → **Client/Server Configuration** → **Both**, Port `9000`).
2. Run a Cloudflare Tunnel:
   ```powershell
   cloudflared.exe tunnel --url http://127.0.0.1:9000
   ```
3. Copy the public `https://....trycloudflare.com` URL.
4. Open your **Vercel Web App URL** → click **Tally URL / Settings** in the top bar → paste the tunnel URL → click **Test Tally Connection** → **Save Settings**.

---

## Option 2: Deploy Directly on the Windows Server Running Tally (Local/LAN)
1. Copy or clone `TALLY` to `D:\TALLY` on the Windows Server.
2. Run in PowerShell:
   ```powershell
   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
   .\deploy-windows.ps1
   ```
3. Open `http://localhost:3003` (runs alongside your existing AKFD portal on `3000`/`8000` without port conflicts).

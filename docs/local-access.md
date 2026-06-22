# Local Access

Mainline should use private network exposure first. It can launch autonomous agents against local repositories, so public access needs explicit authentication and a smaller security model before it is treated as safe.

## Recommendation

Use Tailscale for personal access across your own devices. Install Tailscale on the Mac running Mainline and on your phone, keep both in the same tailnet, then expose the browser frontend and API only inside that private network.

Cloudflare Tunnel is the better tool when you need a normal public URL, a custom domain, or browser access from devices where Tailscale is not installed. For Mainline, put Cloudflare Access in front before exposing anything beyond your own tailnet.

## Current Alpha Requirements

The desktop `.app` is a Tauri shell. Mobile access means running the web frontend in a browser and pointing it at the API:

- set `VITE_MAINLINE_API_URL` to the tailnet or tunnel URL for the API before starting/building the frontend;
- add that frontend origin to `MAINLINE_ALLOWED_ORIGINS`;
- keep Postgres and FastAPI running locally;
- do not expose agent-run endpoints publicly without authentication.

## Useful Starting Points

- Tailscale Serve: private reverse proxy for services inside your tailnet.
- Tailscale Funnel: public internet exposure for a local service when you intentionally want a public URL.
- Cloudflare Tunnel: outbound-only connection from a local service to Cloudflare.
- Cloudflare Access: identity gate for self-hosted applications behind Cloudflare.

Official docs:

- https://tailscale.com/kb/1242/tailscale-serve
- https://tailscale.com/docs/features/tailscale-funnel
- https://developers.cloudflare.com/tunnel/
- https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/self-hosted-apps/

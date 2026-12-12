# Security maintenance

## Browser and transport

Vercel emits HSTS, nosniff, same-origin framing restrictions, a restrictive referrer policy, capability restrictions and an OAuth-compatible opener policy. CSP is Report-Only so it can be evaluated before enforcement. No report collector is configured: review browser diagnostics during representative sign-in, upload and diagram sessions. Report-Only frame-ancestors is not the enforcing frame control; X-Frame-Options SAMEORIGIN blocks other origins while allowing the landing page's embedded dashboard preview. The report-only frame-ancestors directive also permits only the same origin.

## Credentials

VITE variables are public build inputs. Only the documented site URL, Supabase URL and publishable key belong there. Startup validation rejects credential-like variable names and known server-role key formats. Static client-env checks provide a second boundary. Never put OAuth client secrets, service-role keys, webhook secrets or private keys in source, screenshots, issue bodies or logs.

## Authorization

Authenticated server functions and RLS enforce project membership on reads and writes. Private Storage policies check the project's folder and authenticated membership. Removal must revoke access even when a browser retains old data. A hidden menu or cached project list is not authorization.

Invite codes are six ASCII digits, securely generated, hashed for lookup and rate-limited. Any owner reveal uses protected storage and authorization. Successful joins and use increments are transactional; failed attempts use separate records.

## Files and content

Validate attachment extension, size and file contents on the server. Markdown is rendered without raw HTML, and external links use safe opener attributes. Keep upload reservations and private objects inaccessible outside project membership. Never serve uploaded text as executable HTML.

## Deletion and reporting

Deletion requires owner authorization, an exact project name and fresh authentication. Storage cleanup and retained audit/recipient notifications are coordinated by the existing deletion workflow. In-app notifications are used; no email delivery service is assumed.

Run the isolated security tests before changing policies. Follow ../SECURITY.md for private vulnerability reports. robots.txt is crawler guidance, not an access control.

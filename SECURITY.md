# Security Documentation

## Overview

This API has been hardened with enterprise-grade security measures to protect against common web vulnerabilities and attacks.

## Security Features Implemented

### 1. **Rate Limiting** ✅
- **Protection Against**: DDoS attacks, API abuse, brute force attacks
- **Configuration**:
  - Default: 100 requests per minute per IP
  - Configurable via `RATE_LIMIT_MAX` and `RATE_LIMIT_TIME_WINDOW` environment variables
  - Whitelisting available for localhost in development mode
- **Headers Exposed**:
  - `X-RateLimit-Limit`: Maximum requests allowed
  - `X-RateLimit-Remaining`: Remaining requests
  - `X-RateLimit-Reset`: Time until rate limit resets
- **Response on Limit Exceeded**: HTTP 429 with retry-after header

### 2. **Input Validation & Sanitization** ✅
- **Protection Against**: SQL Injection, XSS, Command Injection, Path Traversal
- **Validations**:
  - Latitude: Must be between -90 and 90
  - Longitude: Must be between -180 and 180
  - Ring format: Must match pattern `min-max` (e.g., `0-5`)
  - Maximum radius: 10,000 km
  - String inputs: Sanitized to remove `<`, `>`, `javascript:`, and event handlers
  - Input length limits: kecamatan and kelurahan max 100 characters
  - Alphanumeric validation: Only allow safe characters `[a-zA-Z0-9\s\-]`

### 3. **Security Headers (Helmet)** ✅
- **Protection Against**: XSS, Clickjacking, MIME sniffing, Protocol downgrade attacks
- **Headers Set**:
  - `Content-Security-Policy`: Restricts resource loading
  - `X-Frame-Options`: Prevents clickjacking (set to DENY)
  - `Strict-Transport-Security`: Enforces HTTPS (HSTS)
  - `X-Content-Type-Options`: Prevents MIME sniffing
  - `X-XSS-Protection`: Enables XSS filter in older browsers

### 4. **CORS Configuration** ✅
- **Protection Against**: Unauthorized cross-origin requests
- **Configuration**:
  - Default: Accept all origins (`*`) - **Change in production**
  - Configurable via `CORS_ORIGIN` environment variable
  - Allowed methods: GET, POST only
  - Allowed headers: Content-Type, Authorization
  - Credentials: Disabled by default

### 5. **Request Timeout & Size Limits** ✅
- **Protection Against**: Slow Loris attacks, Memory exhaustion
- **Limits**:
  - HTTP request timeout: 10 seconds
  - Response size limit: 1MB
  - Automatic connection termination on oversized responses

### 6. **Structured Logging** ✅
- **Features**:
  - Request ID tracking (`X-Request-Id`)
  - Sensitive data redaction (authorization headers)
  - Detailed request logging (method, URL, IP, headers)
  - Error logging with stack traces
  - Configurable log level via `LOG_LEVEL`

### 7. **Error Handling** ✅
- **Protection Against**: Information leakage
- **Features**:
  - Generic error messages in production
  - Detailed error messages only in development
  - No stack traces exposed to clients in production
  - Proper HTTP status codes
  - Structured error responses

### 8. **Graceful Shutdown** ✅
- **Features**:
  - Handle SIGTERM and SIGINT signals
  - Close server gracefully
  - Complete ongoing requests before shutdown

## Security Configuration

### Environment Variables

Create a `.env` file based on `.env.example`:

```bash
# Server Configuration
PORT=3001
NODE_ENV=production
HOST=0.0.0.0

# Security Configuration
RATE_LIMIT_MAX=100
RATE_LIMIT_TIME_WINDOW=60000

# CORS Configuration (IMPORTANT: Set specific origins in production)
CORS_ORIGIN=https://yourdomain.com,https://app.yourdomain.com

# Logging
LOG_LEVEL=info
```

### Production Recommendations

#### 1. **Use HTTPS**
```bash
# Use a reverse proxy like Nginx or Caddy
# Or use Fastify's HTTPS support
```

#### 2. **Set Specific CORS Origins**
```bash
# .env
CORS_ORIGIN=https://yourdomain.com,https://app.yourdomain.com
```

#### 3. **Use a Reverse Proxy**
- Nginx, Caddy, or Traefik
- Enable additional security features:
  - SSL/TLS termination
  - Additional rate limiting
  - IP whitelisting/blacklisting
  - Request size limits
  - DDoS protection

#### 4. **Enable Firewall**
```bash
# UFW example (Ubuntu)
sudo ufw allow 443/tcp  # HTTPS
sudo ufw allow 80/tcp   # HTTP (for redirect to HTTPS)
sudo ufw enable
```

#### 5. **Regular Updates**
```bash
# Check for vulnerabilities
npm audit

# Update dependencies
npm update

# Fix vulnerabilities
npm audit fix
```

#### 6. **Monitor and Alert**
- Set up monitoring for:
  - High error rates
  - Unusual traffic patterns
  - Rate limit violations
  - Failed requests
- Use tools like:
  - Prometheus + Grafana
  - ELK Stack
  - DataDog
  - New Relic

#### 7. **Use Process Manager**
```bash
# PM2 example
npm install -g pm2
pm2 start server.js --name ring-api
pm2 startup
pm2 save
```

## Security Testing

### 1. **Input Validation Tests**
```bash
# Test invalid coordinates
curl "http://localhost:3001/search?lat=100&lon=200&ring1=0-5"
# Expected: 400 Bad Request

# Test XSS attempt
curl "http://localhost:3001/search?lat=-6.294847&lon=106.964050&ring1=0-5&kecamatan=<script>alert('xss')</script>"
# Expected: 400 Bad Request (validation failed)

# Test SQL injection attempt
curl "http://localhost:3001/search?lat=-6.294847&lon=106.964050&ring1=0-5&kecamatan=' OR '1'='1"
# Expected: 400 Bad Request (validation failed)
```

### 2. **Rate Limiting Tests**
```bash
# Send 101 requests in 1 minute
for i in {1..101}; do
  curl "http://localhost:3001/search?lat=-6.294847&lon=106.964050&ring1=0-5"
done
# Expected: 101st request returns 429 Too Many Requests
```

### 3. **Security Headers Tests**
```bash
# Check security headers
curl -I "http://localhost:3001/"
# Expected headers:
# X-Frame-Options: DENY
# X-Content-Type-Options: nosniff
# Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
```

## Vulnerability Disclosure

If you discover a security vulnerability, please email: [your-security-email@example.com]

**Please do not** open a public issue for security vulnerabilities.

## Security Checklist

- [x] Rate limiting implemented
- [x] Input validation and sanitization
- [x] Security headers (Helmet)
- [x] CORS configuration
- [x] Request timeout and size limits
- [x] Structured logging with sensitive data redaction
- [x] Secure error handling
- [x] Graceful shutdown
- [ ] HTTPS enforcement (requires reverse proxy or Fastify HTTPS)
- [ ] API authentication/authorization (optional, implement if needed)
- [ ] WAF (Web Application Firewall) - recommended for production

## Additional Security Measures (Optional)

### 1. **API Key Authentication**
Add API key authentication for additional security:

```javascript
// In server.js, add before routes:
fastify.addHook('onRequest', async (request, reply) => {
  const apiKey = request.headers['x-api-key'];
  const validKey = process.env.API_KEY;

  if (validKey && apiKey !== validKey) {
    reply.code(401).send({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Invalid API key'
    });
  }
});
```

### 2. **IP Whitelisting**
```javascript
// Add IP whitelist
const allowedIPs = (process.env.ALLOWED_IPS || '').split(',');

fastify.addHook('onRequest', async (request, reply) => {
  if (allowedIPs.length > 0 && !allowedIPs.includes(request.ip)) {
    reply.code(403).send({
      statusCode: 403,
      error: 'Forbidden',
      message: 'IP not allowed'
    });
  }
});
```

### 3. **Request Signature Verification**
Implement HMAC signature verification for API requests.

## Compliance

This API implementation follows security best practices from:
- OWASP Top 10
- OWASP API Security Top 10
- CWE/SANS Top 25
- Node.js Security Best Practices

## Security Audit Log

| Date | Auditor | Findings | Status |
|------|---------|----------|--------|
| 2024-11-16 | Initial Setup | 8 vulnerabilities found | Fixed |
| - | - | - | - |

## License

This security documentation is part of the Ring Detection API project.

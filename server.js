const fastify = require('fastify')({
  logger: {
    level: process.env.LOG_LEVEL || 'info',
    redact: ['req.headers.authorization', 'req.headers.cookie'], // Redact sensitive data from logs
    serializers: {
      req(request) {
        // Safely truncate long values
        const truncate = (str, maxLen = 200) => {
          if (!str) return str;
          return str.length > maxLen ? str.substring(0, maxLen) + '...' : str;
        };

        return {
          method: request.method,
          url: truncate(request.url, 500),
          hostname: request.hostname,
          remoteAddress: request.ip,
          remotePort: request.socket.remotePort
        };
      }
    }
  },
  trustProxy: true, // Important for rate limiting behind reverse proxy
  disableRequestLogging: false,
  requestIdHeader: 'x-request-id',
  requestIdLogLabel: 'reqId',
  bodyLimit: 1048576, // 1MB max body size
  maxParamLength: 500 // Limit URL parameter length
});

const https = require('https');

// ============================================================================
// SECURITY PLUGINS
// ============================================================================

// Helmet - Security headers
fastify.register(require('@fastify/helmet'), {
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
    }
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  frameguard: {
    action: 'deny'
  },
  noSniff: true,
  xssFilter: true
});

// CORS Configuration
fastify.register(require('@fastify/cors'), {
  origin: process.env.CORS_ORIGIN || '*',
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['X-Request-Id'],
  credentials: false,
  maxAge: 86400
});

// Rate Limiting
fastify.register(require('@fastify/rate-limit'), {
  max: parseInt(process.env.RATE_LIMIT_MAX) || 100,
  timeWindow: parseInt(process.env.RATE_LIMIT_TIME_WINDOW) || 60000, // 1 minute
  cache: 10000,
  allowList: (req) => {
    // Whitelist for localhost in development
    if (process.env.NODE_ENV === 'development') {
      return req.ip === '127.0.0.1' || req.ip === '::1';
    }
    return false;
  },
  addHeaders: {
    'x-ratelimit-limit': true,
    'x-ratelimit-remaining': true,
    'x-ratelimit-reset': true
  },
  errorResponseBuilder: (_request, context) => {
    return {
      statusCode: 429,
      error: 'Too Many Requests',
      message: `Rate limit exceeded. Try again in ${Math.round(context.after / 1000)} seconds.`,
      retryAfter: context.after
    };
  }
});

// ============================================================================
// INPUT VALIDATION SCHEMAS
// ============================================================================

const searchQuerySchema = {
  type: 'object',
  required: ['lat', 'lon'],
  properties: {
    lat: {
      type: 'string',
      pattern: '^-?(?:[0-8]?[0-9]|90)(?:\\.[0-9]{1,10})?$',
      minLength: 1,
      maxLength: 20,
      description: 'Latitude between -90 and 90'
    },
    lon: {
      type: 'string',
      pattern: '^-?(?:1[0-7][0-9]|[0-9]{1,2})(?:\\.[0-9]{1,10})?$',
      minLength: 1,
      maxLength: 20,
      description: 'Longitude between -180 and 180'
    },
    ring1: {
      type: 'string',
      pattern: '^[0-9]{1,5}(?:\\.[0-9]{1,2})?-[0-9]{1,5}(?:\\.[0-9]{1,2})?$',
      minLength: 3,
      maxLength: 20
    },
    ring2: {
      type: 'string',
      pattern: '^[0-9]{1,5}(?:\\.[0-9]{1,2})?-[0-9]{1,5}(?:\\.[0-9]{1,2})?$',
      minLength: 3,
      maxLength: 20
    },
    ring3: {
      type: 'string',
      pattern: '^[0-9]{1,5}(?:\\.[0-9]{1,2})?-[0-9]{1,5}(?:\\.[0-9]{1,2})?$',
      minLength: 3,
      maxLength: 20
    },
    tujuanlat: {
      type: 'string',
      pattern: '^-?(?:[0-8]?[0-9]|90)(?:\\.[0-9]{1,10})?$',
      minLength: 1,
      maxLength: 20
    },
    tujuanlon: {
      type: 'string',
      pattern: '^-?(?:1[0-7][0-9]|[0-9]{1,2})(?:\\.[0-9]{1,10})?$',
      minLength: 1,
      maxLength: 20
    },
    kecamatan: {
      type: 'string',
      minLength: 2,
      maxLength: 100,
      pattern: '^[a-zA-Z0-9\\s-]{2,100}$'
    },
    kelurahan: {
      type: 'string',
      minLength: 2,
      maxLength: 100,
      pattern: '^[a-zA-Z0-9\\s-]{2,100}$'
    }
  }
};

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

// Sanitize string input to prevent injection
function sanitizeInput(input) {
  if (typeof input !== 'string') return input;

  // Limit length to prevent abuse
  if (input.length > 200) {
    input = input.substring(0, 200);
  }

  return input.trim()
    .replace(/[<>]/g, '') // Remove < and >
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '') // Remove event handlers
    .replace(/[\x00-\x1F\x7F]/g, ''); // Remove control characters
}

// Fungsi untuk melakukan request HTTPS dengan timeout
function httpsRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Request timeout'));
    }, 10000); // 10 second timeout

    https.get(url, { ...options, timeout: 10000 }, (res) => {
      clearTimeout(timeout);

      // Security: Limit response size
      let data = '';
      let size = 0;
      const maxSize = 1048576; // 1MB limit

      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxSize) {
          res.destroy();
          reject(new Error('Response too large'));
          return;
        }
        data += chunk;
      });

      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error('Invalid JSON response'));
        }
      });
    }).on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

// Fungsi untuk geocoding - convert alamat ke koordinat
async function geocodeAddress(kecamatan, kelurahan) {
  // Sanitize inputs
  const cleanKecamatan = sanitizeInput(kecamatan);
  const cleanKelurahan = kelurahan ? sanitizeInput(kelurahan) : null;

  // Additional validation - prevent empty or invalid inputs
  if (!cleanKecamatan || cleanKecamatan.length < 2) {
    return null;
  }

  const searchQuery = cleanKelurahan
    ? `${cleanKelurahan}, ${cleanKecamatan}, Indonesia`
    : `${cleanKecamatan}, Indonesia`;

  // Prevent SSRF by only allowing nominatim.openstreetmap.org
  const url = `https://nominatim.openstreetmap.org/search?` +
    `q=${encodeURIComponent(searchQuery)}&` +
    `format=json&` +
    `limit=1&` +
    `addressdetails=1`;

  try {
    const results = await httpsRequest(url, {
      headers: {
        'User-Agent': 'Fastify-Location-App/1.0',
        'Accept': 'application/json'
      }
    });

    if (results && Array.isArray(results) && results.length > 0) {
      const lat = parseFloat(results[0].lat);
      const lon = parseFloat(results[0].lon);

      // Validate returned coordinates are valid
      if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        fastify.log.warn({ lat, lon }, 'Invalid coordinates from geocoding service');
        return null;
      }

      return {
        lat: lat,
        lon: lon,
        display_name: sanitizeInput(results[0].display_name || 'Unknown')
      };
    }
    return null;
  } catch (error) {
    fastify.log.error({ err: { message: error.message } }, 'Geocoding error');
    return null;
  }
}

// Fungsi untuk menghitung jarak antara dua koordinat menggunakan Haversine formula
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Radius bumi dalam kilometer
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;
  return distance;
}

function toRad(degrees) {
  return degrees * (Math.PI / 180);
}

// Validate coordinate range
function validateCoordinate(lat, lon) {
  const latitude = parseFloat(lat);
  const longitude = parseFloat(lon);

  if (isNaN(latitude) || isNaN(longitude)) {
    return { valid: false, error: 'Koordinat harus berupa angka' };
  }

  if (latitude < -90 || latitude > 90) {
    return { valid: false, error: 'Latitude harus antara -90 dan 90' };
  }

  if (longitude < -180 || longitude > 180) {
    return { valid: false, error: 'Longitude harus antara -180 dan 180' };
  }

  return { valid: true, lat: latitude, lon: longitude };
}

// Validate ring format
function validateRing(ring) {
  if (!ring) return { valid: true };

  // Prevent ReDoS by using a simpler, safer regex with quantifier limits
  const match = ring.match(/^([0-9]{1,5}(?:\.[0-9]{1,2})?)-([0-9]{1,5}(?:\.[0-9]{1,2})?)$/);
  if (!match) {
    return { valid: false, error: 'Format ring tidak valid. Gunakan format: min-max (contoh: 0-5)' };
  }

  const [, min, max] = match;
  const minDist = parseFloat(min);
  const maxDist = parseFloat(max);

  // Additional validation
  if (isNaN(minDist) || isNaN(maxDist)) {
    return { valid: false, error: 'Nilai ring harus berupa angka yang valid' };
  }

  if (minDist < 0 || maxDist < 0) {
    return { valid: false, error: 'Nilai ring tidak boleh negatif' };
  }

  if (minDist >= maxDist) {
    return { valid: false, error: 'Nilai minimum harus lebih kecil dari maksimum' };
  }

  if (maxDist > 10000) { // Max 10000 km
    return { valid: false, error: 'Radius maksimum adalah 10000 km' };
  }

  return { valid: true, min: minDist, max: maxDist };
}

// ============================================================================
// ROUTES
// ============================================================================

// Health check endpoint (no rate limit)
fastify.get('/health', {
  config: {
    rateLimit: false
  }
}, async () => {
  return {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  };
});

// Main search endpoint
fastify.get('/search', {
  schema: {
    querystring: searchQuerySchema,
    response: {
      200: {
        type: 'object',
        properties: {
          geocoding_info: {
            type: 'object',
            properties: {
              search_query: { type: 'string' },
              found_location: { type: 'string' },
              coordinates: {
                type: 'object',
                properties: {
                  lat: { type: 'number' },
                  lon: { type: 'number' }
                }
              }
            }
          },
          tujuan_status: {
            type: 'object',
            properties: {
              jarak_km: { type: 'number' },
              area: { type: 'string' },
              radius: { type: 'string' }
            }
          }
        }
      },
      400: {
        type: 'object',
        properties: {
          statusCode: { type: 'number' },
          error: { type: 'string' },
          message: { type: 'string' }
        }
      }
    }
  }
}, async (request, reply) => {
  try {
    const { lat, lon, ring1, ring2, ring3, tujuanlat, tujuanlon, kecamatan, kelurahan } = request.query;

    // Validate center coordinates
    const centerValidation = validateCoordinate(lat, lon);
    if (!centerValidation.valid) {
      return reply.code(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: centerValidation.error
      });
    }

    const latitude = centerValidation.lat;
    const longitude = centerValidation.lon;

    // Parse and validate ring parameters
    const rings = [];

    for (const [name, value] of [['ring1', ring1], ['ring2', ring2], ['ring3', ring3]]) {
      if (value) {
        const ringValidation = validateRing(value);
        if (!ringValidation.valid) {
          return reply.code(400).send({
            statusCode: 400,
            error: 'Bad Request',
            message: `${name}: ${ringValidation.error}`
          });
        }
        rings.push({ name, range: value });
      }
    }

    if (rings.length === 0) {
      return reply.code(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Minimal satu ring harus didefinisikan (ring1, ring2, atau ring3)'
      });
    }

    const result = {};

    // Tentukan koordinat tujuan
    let targetLat = null;
    let targetLon = null;

    // Prioritas 1: Jika ada tujuanlat dan tujuanlon langsung
    if (tujuanlat && tujuanlon) {
      const targetValidation = validateCoordinate(tujuanlat, tujuanlon);
      if (!targetValidation.valid) {
        return reply.code(400).send({
          statusCode: 400,
          error: 'Bad Request',
          message: `Koordinat tujuan: ${targetValidation.error}`
        });
      }
      targetLat = targetValidation.lat;
      targetLon = targetValidation.lon;
    }
    // Prioritas 2: Jika ada kecamatan atau kelurahan, lakukan geocoding
    else if (kecamatan || kelurahan) {
      if (!kecamatan) {
        return reply.code(400).send({
          statusCode: 400,
          error: 'Bad Request',
          message: 'Parameter kecamatan diperlukan jika menggunakan geocoding'
        });
      }

      request.log.info({ kecamatan, kelurahan }, 'Geocoding request');
      const geocodedLocation = await geocodeAddress(kecamatan, kelurahan);

      if (!geocodedLocation) {
        return reply.code(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: 'Lokasi tidak ditemukan'
        });
      }

      targetLat = geocodedLocation.lat;
      targetLon = geocodedLocation.lon;
      result.geocoding_info = {
        search_query: kelurahan ? `${kelurahan}, ${kecamatan}` : kecamatan,
        found_location: geocodedLocation.display_name,
        coordinates: {
          lat: targetLat,
          lon: targetLon
        }
      };
    }

    // Jika ada koordinat tujuan
    if (targetLat !== null && targetLon !== null) {
      const distanceToTarget = calculateDistance(latitude, longitude, targetLat, targetLon);

      let targetRing = 'DILUAR_JANGKAUAN';
      let targetRadius = null;

      for (const ring of rings) {
        const [minDist, maxDist] = ring.range.split('-').map(Number);
        if (distanceToTarget >= minDist && distanceToTarget < maxDist) {
          targetRing = ring.name.toUpperCase();
          targetRadius = `${minDist}-${maxDist} KM`;
          break;
        }
      }

      if (targetRing === 'DILUAR_JANGKAUAN') {
        const lastRing = rings[rings.length - 1];
        const [, maxDist] = lastRing.range.split('-').map(Number);
        if (distanceToTarget >= maxDist) {
          targetRing = `DILUAR_JANGKAUAN_>${lastRing.name.toUpperCase()}`;
          targetRadius = `> ${maxDist} KM`;
        }
      }

      result.tujuan_status = {
        jarak_km: parseFloat(distanceToTarget.toFixed(3)),
        area: targetRing,
        radius: targetRadius
      };
    }

    return reply.send(result);

  } catch (error) {
    request.log.error({ err: error }, 'Internal server error');
    return reply.code(500).send({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Terjadi kesalahan pada server'
    });
  }
});

// API Documentation endpoint
fastify.get('/', {
  config: {
    rateLimit: {
      max: 20,
      timeWindow: 60000
    }
  }
}, async () => {
  return {
    name: 'Ring Detection API',
    version: '1.0.0',
    description: 'API Untuk Menentukan Ring Berdasarkan Koordinat atau Alamat',
    endpoints: {
      '/health': {
        method: 'GET',
        description: 'Health check endpoint',
        rateLimit: 'No limit'
      },
      '/search': {
        method: 'GET',
        description: 'Menentukan ring dari koordinat tujuan atau alamat (kecamatan/kelurahan)',
        rateLimit: '100 requests per minute',
        parameters: {
          required: {
            lat: 'Latitude titik pusat (-90 to 90)',
            lon: 'Longitude titik pusat (-180 to 180)',
            ring1: 'Range radius ring 1 (format: min-max, contoh: 0-5)'
          },
          optional: {
            ring2: 'Range radius ring 2 (format: min-max, contoh: 5-10)',
            ring3: 'Range radius ring 3 (format: min-max, contoh: 10-15)',
            tujuanlat: 'Latitude titik tujuan',
            tujuanlon: 'Longitude titik tujuan',
            kecamatan: 'Nama kecamatan tujuan',
            kelurahan: 'Nama kelurahan tujuan (opsional)'
          }
        },
        examples: {
          with_coordinates: '/search?lat=-6.294847&lon=106.964050&ring1=0-5&ring2=5-10&ring3=10-15&tujuanlat=-6.300000&tujuanlon=106.970000',
          with_address: '/search?lat=-6.294847&lon=106.964050&ring1=0-5&ring2=5-10&ring3=10-15&kecamatan=cilandak&kelurahan=pondok%20labu'
        }
      }
    },
    security: {
      rateLimit: 'Enabled',
      cors: 'Configured',
      helmet: 'Enabled',
      inputValidation: 'Enabled'
    },
    note: 'Jarak dalam satuan kilometer (km). Geocoding menggunakan OpenStreetMap Nominatim.'
  };
});

// 404 handler
fastify.setNotFoundHandler((_request, reply) => {
  reply.code(404).send({
    statusCode: 404,
    error: 'Not Found',
    message: 'Route not found'
  });
});

// Error handler
fastify.setErrorHandler((error, request, reply) => {
  // Safely log error without leaking sensitive info
  request.log.error({
    err: {
      message: error.message,
      statusCode: error.statusCode,
      code: error.code
    },
    url: request.url
  }, 'Request error');

  // Never leak error details in production
  const isDev = process.env.NODE_ENV === 'development';

  if (error.validation) {
    return reply.code(400).send({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Validasi input gagal'
      // NEVER expose validation details even in dev - can leak business logic
    });
  }

  // Safe error response
  const statusCode = error.statusCode || 500;
  const errorName = statusCode === 500 ? 'Internal Server Error' : (error.name || 'Error');
  const errorMessage = isDev && statusCode !== 500
    ? error.message
    : (statusCode === 500 ? 'Terjadi kesalahan pada server' : 'Request tidak valid');

  reply.code(statusCode).send({
    statusCode: statusCode,
    error: errorName,
    message: errorMessage
  });
});

// ============================================================================
// SERVER STARTUP
// ============================================================================

const start = async () => {
  try {
    const PORT = parseInt(process.env.PORT) || 3001;
    const HOST = process.env.HOST || '0.0.0.0';

    await fastify.listen({ port: PORT, host: HOST });

    fastify.log.info(`🚀 Server running at http://localhost:${PORT}`);
    fastify.log.info(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
    fastify.log.info(`🔒 Security features enabled: Helmet, CORS, Rate Limiting, Input Validation`);
    fastify.log.info(`📝 Example: http://localhost:${PORT}/search?lat=-6.294847&lon=106.964050&ring1=0-5&ring2=5-10&ring3=10-15&kecamatan=bekasi`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

// Graceful shutdown
process.on('SIGTERM', async () => {
  fastify.log.info('SIGTERM signal received: closing HTTP server');
  await fastify.close();
  process.exit(0);
});

process.on('SIGINT', async () => {
  fastify.log.info('SIGINT signal received: closing HTTP server');
  await fastify.close();
  process.exit(0);
});

start();

# API Penentuan Ring Berdasarkan Koordinat atau Alamat

[![Security Grade](https://img.shields.io/badge/security-enterprise-brightgreen)](SECURITY.md)
[![Node.js](https://img.shields.io/badge/node-%3E%3D14-brightgreen)](https://nodejs.org/)
[![License](https://img.shields.io/badge/license-ISC-blue)](LICENSE)

API berbasis Node.js dengan Fastify untuk menentukan ring (zona radius) dari suatu koordinat tujuan atau alamat (kecamatan/kelurahan) relatif terhadap titik pusat.

**🔒 Enterprise-Grade Security** - Dilengkapi dengan rate limiting, input validation, security headers, CORS, dan logging.

## Fitur

### Core Features
- ✅ Menentukan ring berdasarkan koordinat langsung (latitude/longitude)
- ✅ Menentukan ring berdasarkan alamat (kecamatan dan kelurahan)
- ✅ Geocoding otomatis menggunakan OpenStreetMap Nominatim API
- ✅ Perhitungan jarak menggunakan Haversine Formula
- ✅ Support multiple rings (ring1, ring2, ring3)
- ✅ Custom range radius per ring
- ✅ Response format JSON yang informatif

### Security Features
- 🔒 **Rate Limiting** - Proteksi dari DDoS dan API abuse (100 req/min default)
- 🔒 **Input Validation** - Validasi ketat dengan JSON Schema
- 🔒 **Security Headers** - Helmet.js (XSS, Clickjacking protection)
- 🔒 **CORS Configuration** - Konfigurasi cross-origin yang aman
- 🔒 **Request Timeout** - Proteksi dari slow attacks (10s timeout)
- 🔒 **Size Limits** - Response size limit (1MB max)
- 🔒 **Structured Logging** - Request tracking dengan sensitive data redaction
- 🔒 **Graceful Shutdown** - Proper signal handling

## Instalasi

### Requirements
- Node.js (v14 atau lebih tinggi)
- npm

### Langkah Instalasi

1. Clone repository ini:
```bash
git clone https://github.com/stereochorus/kecamatankelurahan_by_radius.git
cd kecamatankelurahan_by_radius
```

2. Install dependencies:
```bash
npm install
```

3. (Optional) Copy dan configure environment variables:
```bash
cp .env.example .env
# Edit .env sesuai kebutuhan
```

4. Jalankan server:
```bash
npm start
```

Server akan berjalan di `http://localhost:3001`

### Production Deployment

Untuk production, gunakan environment variables dan process manager:

```bash
# Set environment
export NODE_ENV=production
export PORT=3001
export RATE_LIMIT_MAX=100
export CORS_ORIGIN=https://yourdomain.com

# Using PM2
npm install -g pm2
pm2 start server.js --name ring-api
pm2 startup
pm2 save
```

## Cara Penggunaan

### Endpoint

```
GET /search
```

### Parameter

#### Required Parameters
- `lat` - Latitude titik pusat
- `lon` - Longitude titik pusat
- `ring1` - Range radius ring 1 (format: `min-max`, contoh: `0-5`)
- `ring2` - Range radius ring 2 (format: `min-max`, contoh: `5-10`) - **optional**
- `ring3` - Range radius ring 3 (format: `min-max`, contoh: `10-15`) - **optional**

#### Optional Parameters (Pilih salah satu)

**Opsi 1: Gunakan Koordinat Langsung**
- `tujuanlat` - Latitude titik tujuan
- `tujuanlon` - Longitude titik tujuan

**Opsi 2: Gunakan Alamat (Geocoding Otomatis)**
- `kecamatan` - Nama kecamatan tujuan (required untuk geocoding)
- `kelurahan` - Nama kelurahan tujuan (optional, untuk hasil lebih akurat)

## Contoh Penggunaan

### 1. Menggunakan Koordinat Langsung

**Request:**
```
GET http://localhost:3001/search?lat=-6.294847&lon=106.964050&ring1=0-5&ring2=5-10&ring3=10-15&tujuanlat=-6.300000&tujuanlon=106.970000
```

**Response:**
```json
{
  "tujuan_status": {
    "jarak_km": 0.872,
    "area": "RING1",
    "radius": "0-5 KM"
  }
}
```

### 2. Menggunakan Kecamatan dan Kelurahan

**Request:**
```
GET http://localhost:3001/search?lat=-6.294847&lon=106.964050&ring1=0-5&ring2=5-10&ring3=10-15&kecamatan=jatiasih&kelurahan=jatirasa
```

**Response:**
```json
{
  "geocoding_info": {
    "search_query": "jatirasa, jatiasih",
    "found_location": "SDN Jatirasa III, Jalan Maluku, Komplek Kemang IFI Graha, Jatirasa, Bekasi, Jawa Barat, Jawa, 17424, Indonesia",
    "coordinates": {
      "lat": -6.2911779,
      "lon": 106.9704877
    }
  },
  "tujuan_status": {
    "jarak_km": 0.82,
    "area": "RING1",
    "radius": "0-5 KM"
  }
}
```

### 3. Hanya Menggunakan Kecamatan

**Request:**
```
GET http://localhost:3001/search?lat=-6.294847&lon=106.964050&ring1=0-5&ring2=5-10&ring3=10-15&kecamatan=bekasi
```

**Response:**
```json
{
  "geocoding_info": {
    "search_query": "bekasi",
    "found_location": "Bekasi, Jawa Barat, Jawa, Indonesia",
    "coordinates": {
      "lat": -6.2349858,
      "lon": 106.9945444
    }
  },
  "tujuan_status": {
    "jarak_km": 7.461,
    "area": "RING2",
    "radius": "5-10 KM"
  }
}
```

### 4. Tujuan Di Luar Jangkauan

**Request:**
```
GET http://localhost:3001/search?lat=-6.294847&lon=106.964050&ring1=0-5&ring2=5-10&ring3=10-15&kecamatan=cilandak&kelurahan=pondok%20labu
```

**Response:**
```json
{
  "geocoding_info": {
    "search_query": "pondok labu, cilandak",
    "found_location": "Pondok Labu, Cilandak, Jakarta Selatan, Daerah Khusus ibukota Jakarta, Jawa, 12450, Indonesia",
    "coordinates": {
      "lat": -6.3091437,
      "lon": 106.7979382
    }
  },
  "tujuan_status": {
    "jarak_km": 18.428,
    "area": "DILUAR_JANGKAUAN_>RING3",
    "radius": "> 15 KM"
  }
}
```

## Response Format

### Struktur Response

```json
{
  "geocoding_info": {        // Muncul jika menggunakan kecamatan/kelurahan
    "search_query": "string",
    "found_location": "string",
    "coordinates": {
      "lat": number,
      "lon": number
    }
  },
  "tujuan_status": {
    "jarak_km": number,      // Jarak dalam kilometer
    "area": "string",        // RING1, RING2, RING3, atau DILUAR_JANGKAUAN_>RING3
    "radius": "string"       // Range radius dalam format "min-max KM"
  }
}
```

### Nilai `area` yang Mungkin

- `RING1` - Tujuan berada dalam ring 1
- `RING2` - Tujuan berada dalam ring 2
- `RING3` - Tujuan berada dalam ring 3
- `DILUAR_JANGKAUAN_>RING3` - Tujuan berada di luar ring terakhir

### Nilai `radius` yang Mungkin

- `"0-5 KM"` - Untuk RING1 dengan range 0-5 km
- `"5-10 KM"` - Untuk RING2 dengan range 5-10 km
- `"10-15 KM"` - Untuk RING3 dengan range 10-15 km
- `"> 15 KM"` - Untuk lokasi di luar ring terakhir

## Error Handling

### 400 Bad Request
Terjadi ketika parameter required tidak lengkap:
```json
{
  "error": "Parameter lat dan lon diperlukan"
}
```

### 404 Not Found
Terjadi ketika alamat tidak ditemukan dalam geocoding:
```json
{
  "error": "Lokasi tidak ditemukan",
  "detail": "Tidak dapat menemukan koordinat untuk jatirasa, jatiasih"
}
```

### 500 Internal Server Error
Terjadi ketika ada error di server:
```json
{
  "error": "Terjadi kesalahan saat memproses request",
  "details": "Error message"
}
```

## Teknologi

- **Framework**: [Fastify](https://www.fastify.io/) - Fast and low overhead web framework
- **Geocoding**: [OpenStreetMap Nominatim API](https://nominatim.openstreetmap.org/) - Free geocoding service
- **Distance Calculation**: Haversine Formula - Menghitung jarak antar koordinat di permukaan bumi

## Catatan Penting

- Jarak dihitung dalam satuan **kilometer (km)**
- Geocoding menggunakan OpenStreetMap Nominatim API (gratis, no API key required)
- Akurasi geocoding tergantung pada kelengkapan data di OpenStreetMap
- Server default berjalan di port **3001** (dapat diubah dengan environment variable `PORT`)
- API tidak memerlukan database, semua operasi dilakukan secara real-time

## Development

### Menjalankan dalam Development Mode

```bash
npm run dev
```

### Environment Variables

```bash
# Server Configuration
PORT=3001                    # Port server
NODE_ENV=production          # Environment (development/production)
HOST=0.0.0.0                # Bind address

# Security Configuration
RATE_LIMIT_MAX=100          # Max requests per time window
RATE_LIMIT_TIME_WINDOW=60000 # Time window in milliseconds (1 minute)

# CORS Configuration
CORS_ORIGIN=*               # Allowed origins (use specific domains in production)

# Logging
LOG_LEVEL=info              # Log level (error, warn, info, debug, trace)
```

## Security

API ini dilengkapi dengan fitur keamanan enterprise-grade:

### Proteksi yang Diimplementasikan

- ✅ **Rate Limiting** - Mencegah DDoS dan API abuse
- ✅ **Input Validation** - Validasi ketat dengan JSON Schema
- ✅ **Security Headers** - Helmet.js (XSS, Clickjacking, MIME sniffing protection)
- ✅ **CORS Configuration** - Konfigurasi cross-origin yang aman
- ✅ **Request Timeout & Size Limits** - Proteksi dari slow attacks
- ✅ **Structured Logging** - Audit trail dengan sensitive data redaction
- ✅ **Safe Error Handling** - Tidak expose internal details di production
- ✅ **Graceful Shutdown** - Proper signal handling

### Security Best Practices

**📖 Dokumentasi lengkap**: Lihat [SECURITY.md](SECURITY.md) untuk detail keamanan, konfigurasi production, dan security testing.

**⚠️ Rekomendasi Production**:
1. Set `NODE_ENV=production`
2. Gunakan HTTPS (via reverse proxy)
3. Set CORS origin yang spesifik
4. Monitor rate limit violations
5. Regular security audit: `npm audit`

### Health Check

Endpoint untuk monitoring:
```
GET /health
```

Response:
```json
{
  "status": "healthy",
  "timestamp": "2024-11-16T00:00:00.000Z",
  "uptime": 123.45
}
```

## Kontribusi

Kontribusi selalu diterima! Silakan buat pull request atau issue untuk saran dan perbaikan.

## License

ISC

## Author

stereochorus

## Repository

https://github.com/stereochorus/kecamatankelurahan_by_radius

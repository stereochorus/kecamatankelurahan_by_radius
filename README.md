# API Penentuan Ring Berdasarkan Koordinat atau Alamat

API berbasis Node.js dengan Fastify untuk menentukan ring (zona radius) dari suatu koordinat tujuan atau alamat (kecamatan/kelurahan) relatif terhadap titik pusat.

## Fitur

- ✅ Menentukan ring berdasarkan koordinat langsung (latitude/longitude)
- ✅ Menentukan ring berdasarkan alamat (kecamatan dan kelurahan)
- ✅ Geocoding otomatis menggunakan OpenStreetMap Nominatim API
- ✅ Perhitungan jarak menggunakan Haversine Formula
- ✅ Support multiple rings (ring1, ring2, ring3)
- ✅ Custom range radius per ring
- ✅ Response format JSON yang informatif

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

3. Jalankan server:
```bash
npm start
```

Server akan berjalan di `http://localhost:3001`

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

- `PORT` - Port untuk menjalankan server (default: 3001)

## Kontribusi

Kontribusi selalu diterima! Silakan buat pull request atau issue untuk saran dan perbaikan.

## License

ISC

## Author

stereochorus

## Repository

https://github.com/stereochorus/kecamatankelurahan_by_radius

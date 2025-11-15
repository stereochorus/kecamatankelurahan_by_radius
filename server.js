const fastify = require('fastify')({ logger: true });
const https = require('https');

// Fungsi untuk melakukan request HTTPS
function httpsRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    https.get(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

// Fungsi untuk geocoding - convert alamat ke koordinat
async function geocodeAddress(kecamatan, kelurahan) {
  // Buat query search yang lebih spesifik
  const searchQuery = kelurahan ? `${kelurahan}, ${kecamatan}, Indonesia` : `${kecamatan}, Indonesia`;
  const url = `https://nominatim.openstreetmap.org/search?` +
    `q=${encodeURIComponent(searchQuery)}&` +
    `format=json&` +
    `limit=1&` +
    `addressdetails=1`;

  try {
    const results = await httpsRequest(url, { headers: { 'User-Agent': 'Fastify-Location-App' } });

    if (results && results.length > 0) {
      return {
        lat: parseFloat(results[0].lat),
        lon: parseFloat(results[0].lon),
        display_name: results[0].display_name
      };
    }
    return null;
  } catch (error) {
    console.error('Geocoding error:', error);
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
  return distance; // dalam kilometer
}

function toRad(degrees) {
  return degrees * (Math.PI / 180);
}

// Route untuk menentukan ring dari koordinat tujuan
fastify.get('/search', async (request, reply) => {
  try {
    const { lat, lon, ring1, ring2, ring3, tujuanlat, tujuanlon, kecamatan, kelurahan } = request.query;

    if (!lat || !lon) {
      return reply.status(400).send({
        error: 'Parameter lat dan lon diperlukan'
      });
    }

    const latitude = parseFloat(lat);
    const longitude = parseFloat(lon);

    // Parse ring parameters (format: "0-5", "5-10", "10-15")
    const rings = [];
    if (ring1) rings.push({ name: 'ring1', range: ring1 });
    if (ring2) rings.push({ name: 'ring2', range: ring2 });
    if (ring3) rings.push({ name: 'ring3', range: ring3 });

    if (rings.length === 0) {
      return reply.status(400).send({
        error: 'Minimal satu ring harus didefinisikan (ring1, ring2, atau ring3)'
      });
    }

    const result = {};

    // Tentukan koordinat tujuan
    let targetLat = null;
    let targetLon = null;
    let geocodedLocation = null;

    // Prioritas 1: Jika ada tujuanlat dan tujuanlon langsung
    if (tujuanlat && tujuanlon) {
      targetLat = parseFloat(tujuanlat);
      targetLon = parseFloat(tujuanlon);
    }
    // Prioritas 2: Jika ada kecamatan atau kelurahan, lakukan geocoding
    else if (kecamatan || kelurahan) {
      if (!kecamatan) {
        return reply.status(400).send({
          error: 'Parameter kecamatan diperlukan jika menggunakan geocoding'
        });
      }

      console.log(`Geocoding: ${kelurahan ? kelurahan + ', ' : ''}${kecamatan}`);
      geocodedLocation = await geocodeAddress(kecamatan, kelurahan);

      if (!geocodedLocation) {
        return reply.status(404).send({
          error: 'Lokasi tidak ditemukan',
          detail: `Tidak dapat menemukan koordinat untuk ${kelurahan ? kelurahan + ', ' : ''}${kecamatan}`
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

    // Jika ada koordinat tujuan (baik dari parameter langsung atau hasil geocoding)
    if (targetLat !== null && targetLon !== null) {
      const distanceToTarget = calculateDistance(latitude, longitude, targetLat, targetLon);

      // Tentukan masuk ring mana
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

      // Jika tidak masuk ring manapun, cek apakah lebih dari ring terakhir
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
    console.error('Error:', error);
    return reply.status(500).send({
      error: 'Terjadi kesalahan saat memproses request',
      details: error.message
    });
  }
});

// Route untuk testing
fastify.get('/', async () => {
  return {
    message: 'API Untuk Menentukan Ring Berdasarkan Koordinat atau Alamat',
    endpoints: {
      '/search': {
        description: 'Menentukan ring dari koordinat tujuan atau alamat (kecamatan/kelurahan)',
        parameters: {
          required: {
            lat: 'Latitude titik pusat',
            lon: 'Longitude titik pusat',
            ring1: 'Range radius ring 1 (format: min-max, contoh: 0-5)',
            ring2: 'Range radius ring 2 (format: min-max, contoh: 5-10)',
            ring3: 'Range radius ring 3 (format: min-max, contoh: 10-15)'
          },
          optional_group_1: {
            description: 'Gunakan koordinat langsung',
            tujuanlat: 'Latitude titik tujuan',
            tujuanlon: 'Longitude titik tujuan'
          },
          optional_group_2: {
            description: 'ATAU gunakan alamat (akan di-geocode otomatis)',
            kecamatan: 'Nama kecamatan tujuan',
            kelurahan: 'Nama kelurahan tujuan (opsional, untuk hasil lebih akurat)'
          }
        },
        examples: {
          with_coordinates: '/search?lat=-6.294847&lon=106.964050&ring1=0-5&ring2=5-10&ring3=10-15&tujuanlat=-6.300000&tujuanlon=106.970000',
          with_address: '/search?lat=-6.294847&lon=106.964050&ring1=0-5&ring2=5-10&ring3=10-15&kecamatan=cilandak&kelurahan=pondok labu'
        }
      }
    },
    note: 'Jarak dalam satuan kilometer (km). Geocoding menggunakan OpenStreetMap Nominatim.'
  };
});

// Start server
const start = async () => {
  try {
    const PORT = process.env.PORT || 3001;
    await fastify.listen({ port: PORT, host: '0.0.0.0' });
    console.log(`Server running at http://localhost:${PORT}`);
    console.log(`Contoh: http://localhost:${PORT}/search?lat=13.7527296&lon=100.5682688&ring1=0-15&ring2=15-30&ring3=30-45`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();

import axios from "axios";

const API_BASE = import.meta.env.VITE_API_BASE_URL;

let cachedSportsData = null;
let allSchedulesRequest = null;

export async function fetchSports() {
  if (cachedSportsData) {
    return cachedSportsData;
  }
  const { data } = await axios.get(`${API_BASE}/sports`);
  if (data && Array.isArray(data.sports)) {
    data.sports = data.sports.map(s => {
      if (s.icon && s.icon.startsWith('/')) {
        return { ...s, icon: `${import.meta.env.BASE_URL}${s.icon.slice(1)}` };
      }
      return s;
    });
  }
  cachedSportsData = data;
  return data;
}

// ── Schedules for a sport ────────────────────────────────────────────────────
export async function fetchSchedules(sport) {
  const { data } = await axios.get(`${API_BASE}/sports/${encodeURIComponent(sport)}/schedules`);
  return data;
}

export function fetchAllSchedules() {
  if (!allSchedulesRequest) {
    allSchedulesRequest = axios.get(`${API_BASE}/schedules`)
      .then(({ data }) => data)
      .catch(async () => {
        // API Gateway's undeployed route returns a 404 without CORS headers,
        // which browsers report as a network error. Use the existing endpoints.
        const { sports } = await fetchSports();
        const results = [];
        for (let index = 0; index < sports.length; index += 4) {
          const group = sports.slice(index, index + 4);
          const pages = await Promise.all(group.map(async ({ sport }) => {
            const schedules = await fetchSchedules(sport);
            return schedules.map((row) => ({ ...row, sport }));
          }));
          results.push(...pages.flat());
        }
        return results;
      })
      .catch((error) => {
        allSchedulesRequest = null;
        throw error;
      });
  }
  return allSchedulesRequest;
}

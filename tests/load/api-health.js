import http from "k6/http";
import { check } from "k6";

const baseUrl = (__ENV.BASE_URL || "http://127.0.0.1:4000").replace(/\/$/, "");
const rate = Number(__ENV.RATE || 5);
const duration = __ENV.DURATION || "1m";
const preAllocatedVUs = Number(__ENV.PREALLOCATED_VUS || 10);
const maxVUs = Number(__ENV.MAX_VUS || 50);
const localTarget = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(baseUrl);

if (!localTarget && __ENV.ALLOW_NONLOCAL_LOAD_TEST !== "true") {
  throw new Error(
    "Refusing to load-test a non-local target. Set ALLOW_NONLOCAL_LOAD_TEST=true only for an environment you own and have approval to test.",
  );
}
if (!Number.isInteger(rate) || rate < 1 || rate > 1000) {
  throw new Error("RATE must be an integer between 1 and 1000 requests per second.");
}
if (!Number.isInteger(preAllocatedVUs) || preAllocatedVUs < 1 || preAllocatedVUs > 500) {
  throw new Error("PREALLOCATED_VUS must be an integer between 1 and 500.");
}
if (!Number.isInteger(maxVUs) || maxVUs < preAllocatedVUs || maxVUs > 1000) {
  throw new Error("MAX_VUS must be at least PREALLOCATED_VUS and no greater than 1000.");
}

export const options = {
  scenarios: {
    readiness_probe: {
      executor: "constant-arrival-rate",
      rate,
      timeUnit: "1s",
      duration,
      preAllocatedVUs,
      maxVUs,
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
  },
};

export default function () {
  const live = http.get(`${baseUrl}/health/live`, { tags: { probe: "liveness" } });
  check(live, {
    "liveness returns HTTP 200": (response) => response.status === 200,
  });

  const ready = http.get(`${baseUrl}/health/ready`, { tags: { probe: "readiness" } });
  check(ready, {
    "readiness returns HTTP 200": (response) => response.status === 200,
    "readiness reports database connected": (response) => {
      try {
        return response.json("database") === "connected";
      } catch {
        return false;
      }
    },
  });
}

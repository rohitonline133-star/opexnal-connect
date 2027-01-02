export function createHealthHandlers({ pool, isShuttingDown = () => false }) {
  function live(_req, res) {
    return res.status(200).json({
      status: "ok",
      service: "opexnal-api",
    });
  }

  async function ready(_req, res) {
    if (isShuttingDown()) {
      return res.status(503).json({
        status: "not_ready",
        service: "opexnal-api",
        reason: "shutting_down",
      });
    }

    if (!pool) {
      return res.status(503).json({
        status: "not_ready",
        service: "opexnal-api",
        reason: "database_not_configured",
      });
    }

    try {
      await pool.query("SELECT 1");
      return res.status(200).json({
        status: "ok",
        service: "opexnal-api",
        database: "connected",
      });
    } catch {
      return res.status(503).json({
        status: "not_ready",
        service: "opexnal-api",
        reason: "database_unavailable",
      });
    }
  }

  return { live, ready };
}

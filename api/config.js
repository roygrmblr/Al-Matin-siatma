module.exports = function (req, res) {
  const configuredUrl = process.env.SIATMA_API_BASE_URL;
  if (!configuredUrl) {
    return res.status(503).json({
      message: "Environment variable SIATMA_API_BASE_URL belum dikonfigurasi di hosting.",
    });
  }

  let backendUrl;
  try {
    backendUrl = new URL(configuredUrl.trim());
  } catch (error) {
    return res.status(500).json({ message: "SIATMA_API_BASE_URL bukan URL yang valid." });
  }

  const isLocalHttp = backendUrl.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(backendUrl.hostname);
  if ((backendUrl.protocol !== "https:" && !isLocalHttp) ||
      !backendUrl.pathname.replace(/\/+$/, "").endsWith("/api")) {
    return res.status(500).json({
      message: "SIATMA_API_BASE_URL harus URL HTTPS yang berakhiran /api.",
    });
  }

  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({
    apiBaseUrl: backendUrl.toString().replace(/\/+$/, ""),
  });
};

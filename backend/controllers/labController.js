const getLabReport = (req, res) => res.json({
  success: true,
  report: req.data.labReport
});

module.exports = { getLabReport };

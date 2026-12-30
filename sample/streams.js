function registerStreams(app) {
  const channels = new Map();

  app.get('/updates/:id', (req, res) => {
    const { id } = req.params;
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    const clients = channels.get(id) ?? new Set();
    clients.add(res);
    channels.set(id, clients);
    res.on('close', () => {
      clients.delete(res);
      if (!clients.size) channels.delete(id);
    });
    res.flushHeaders();
  });

  // The test controls delivery order without depending on wall-clock delays.
  return (id, status) => {
    for (const client of channels.get(id) ?? []) {
      client.write('data: ' + JSON.stringify({ id, status }) + '\n\n');
    }
  };
}

module.exports = { registerStreams };

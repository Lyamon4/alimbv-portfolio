import { Writable } from 'node:stream';

// ssh2's channel window is independent of the TCP socket's backpressure.
// Wait for both before accepting the next application frame.
export function createSSHOutput(channel, socket) {
  let pending;
  let waitingDrain;
  const output = new Writable({
    highWaterMark: 1,
    write(chunk, encoding, callback) {
      const done = error => {
        if (pending !== done) return;
        pending = undefined;
        if (waitingDrain) socket.removeListener('drain', waitingDrain);
        waitingDrain = undefined;
        callback(error);
      };
      pending = done;
      channel.write(chunk, encoding, error => {
        if (error) done(error);
        else if (socket.destroyed || channel.destroyed) done(new Error('SSH output closed'));
        else if (socket.writableNeedDrain) {
          waitingDrain = () => done();
          socket.once('drain', waitingDrain);
        } else done();
      });
    },
    destroy(error, callback) {
      pending?.(error || new Error('SSH output closed'));
      callback(error);
    },
  });
  const close = () => output.destroy();
  output.on('error', () => {});
  channel.once('close', close);
  socket.once('close', close);
  output.once('close', () => {
    channel.removeListener('close', close);
    socket.removeListener('close', close);
    if (waitingDrain) socket.removeListener('drain', waitingDrain);
  });
  return output;
}

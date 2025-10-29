import { performance } from "perf_hooks";

const requestLogger = (req, res, next) => {
  const startTime = performance.now();
  const { method, originalUrl } = req;

  res.on("finish", () => {
    const duration = performance.now() - startTime;
    const status = res.statusCode;
    const message = `${method} ${originalUrl} ${status} ${duration.toFixed(1)}ms`;
    if (status >= 500) {
      console.error(message);
    } else if (status >= 400) {
      console.warn(message);
    } else {
      console.log(message);
    }
  });

  next();
};

export default requestLogger;

/** 不適合を1行ずつ出して数える */
export function createReporter(log = console.log) {
  const reporter = { failures: 0, log, fail: (where, message) => { reporter.failures++; log(`NG  ${where}  ${message}`) } }
  return reporter
}

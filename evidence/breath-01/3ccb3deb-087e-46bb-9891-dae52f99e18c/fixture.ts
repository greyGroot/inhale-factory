export function calculateBreathingTiming(requestedMinutes: number, secondsPerUnit: number) {
  if (!Number.isInteger(requestedMinutes) || requestedMinutes < 1 || requestedMinutes > 30 ||
      typeof secondsPerUnit !== "number" || !Number.isInteger(secondsPerUnit * 2) ||
      secondsPerUnit < 1 || secondsPerUnit > 10) {
    throw new RangeError("Invalid breathing timing settings");
  }

  const phaseSeconds = [secondsPerUnit, 2 * secondsPerUnit, secondsPerUnit, 2 * secondsPerUnit];
  const cycleSeconds = 6 * secondsPerUnit;
  const cycleCount = Math.floor(requestedMinutes * 60 / cycleSeconds) + 1;
  return { phaseSeconds, cycleSeconds, cycleCount, practiceSeconds: cycleCount * cycleSeconds };
}

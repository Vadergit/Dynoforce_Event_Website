// Input is already signed relative to the selected grip technique.
export const wrongDirection = value => value < -1;
export const directionWarning = pull =>
  pull ? "Achtung, bitte ziehen!" : "Achtung, bitte drücken!";

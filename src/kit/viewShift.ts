// A sideways shift of the whole picture, as a share of its width (positive moves the scene left).
// The tour sets it while the platform screen is docked on the right, so the subject sits in the
// middle of the part still open. It is an off-centre projection, not a moved camera: the view is the
// same, only framed off-centre. The TAA pass adds it to its sub-pixel jitter, since both set the
// camera's view offset.

export const viewShift = { x: 0 };

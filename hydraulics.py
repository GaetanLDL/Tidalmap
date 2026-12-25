"""Hydraulic openings in unsurveyed channel gaps, in Lambert-93 metres."""

def open_jaudy_channel(q, west, north):
    # Pont Canada, Tréguier. On both sides of the gap the surveyed bed
    # continues below the bridge. Only let water traverse the missing cells
    # in the central channel. No source of water or terrain is added.
    x0, x1 = 243350 - west, 243440 - west
    y0, y1 = north - 6871840, north - 6871730
    if not (0 <= x0 < x1 <= q.shape[1] and 0 <= y0 < y1 <= q.shape[0]):
        return None
    window = q[y0:y1, x0:x1]
    missing = window == 1202
    window[missing] = 0  # No additional sill. Access still depends on downstream levels.
    return window, missing

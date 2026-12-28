"""Three bays of chain-link fence with the name of the docks on a rusty plate. The plate looks towards +z, and y 0 is the ground."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from letters import write  # noqa: E402
from parts import Model, build_levels  # noqa: E402

STEEL = "painted-metal #858a8a"
WIRE = "painted-metal #9aa09f"
CREAM = "painted-metal #e3d8bd"
INK = "render #0c0b0a"
RUST = ("painted-metal #7a4326", "painted-metal #93552f", "painted-metal #5d3420")
BAY, HIGH = 2.4, 2.15
HALF = 1.5 * BAY


def mesh(m: Model) -> None:
    """Wire in diamonds, seen from both sides."""
    step, w = (0.13, 0.006) if m.near else (0.3, 0.012)
    low, high = 0.08, HIGH - 0.05
    tall = high - low
    for lean in (-1, 1):
        for i in range(int((2 * HALF + tall) / step)):
            foot = -HALF - tall + (i + 0.5) * step
            # Where the wire enters and leaves the frame.
            a, b = max(0.0, -HALF - foot), min(tall, HALF - foot)
            if b - a < 0.05:
                continue
            p = [(lean * (foot + a - w), low + a, 0), (lean * (foot + a + w), low + a, 0), (lean * (foot + b + w), low + b, 0), (lean * (foot + b - w), low + b, 0)]
            m.add(WIRE, p, [(0, 1, 2, 3), (3, 2, 1, 0)])


def plate(m: Model) -> None:
    wide, tall, y, z = 1.08, 0.62, 1.28, 0.05
    m.box(CREAM, -wide, wide, y - tall, y + tall, z - 0.012, z, skip="")
    if m.far:
        return
    write(m, INK, "PORT CITY", 0.3, 0, y + 0.1, z, 0.02, room=1.94)
    write(m, INK, "DOCKS", 0.3, 0, y - 0.36, z, 0.02)
    # Rust creeps in from the edges and runs down from the bolts.
    count = 64 if m.near else 20
    for i in range(count):
        side = i % 4
        along, reach = m.random.uniform(-1, 1), m.random.random() ** 2.4
        size = m.random.uniform(0.02, 0.07) * (1 if m.near else 1.6)
        if side < 2:
            x, at = along * wide, y + (1 if side else -1) * (tall - size * 0.5 - reach * 0.14)
        else:
            x, at = (1 if side == 2 else -1) * (wide - size * 0.5 - reach * 0.14), y + along * tall
        clamp = lambda px, py: (max(-wide, min(wide, px)), max(y - tall, min(y + tall, py)))  # noqa: E731
        corners = [clamp(x + dx * size, at + dy * size) for dx, dy in ((-1.1, -0.4), (0.1, -1), (1.2, -0.2), (0.7, 0.8), (-0.6, 0.9))]
        m.panel(RUST[i % 3], corners, [], z + 0.002 + i * 0.00002)
    for x in (-wide + 0.1, wide - 0.1):
        for dy in (-tall + 0.1, tall - 0.1):
            m.turned(RUST[2], [(0.03, y + dy - 0.03), (0.03, y + dy + 0.03), (0, y + dy + 0.03)], 6, x, z)
            if m.near:
                m.panel(RUST[1], [(x - 0.012, y + dy - 0.26), (x + 0.008, y + dy - 0.24), (x + 0.022, y + dy), (x - 0.022, y + dy)], [], z + 0.005)


def fence(m: Model) -> None:
    for i in range(4):
        x = -HALF + i * BAY
        m.turned(STEEL, [(0.035, -0.4), (0.035, HIGH), (0, HIGH + 0.03)], 7 if m.near else 4, x, 0)
    for y in (0.08, HIGH - 0.05):
        m.bar(STEEL, (-HALF, y, 0), (HALF, y, 0), 0.04)
    if m.far:
        m.add("glass-clear #8d9294", [(-HALF, 0.1, 0), (HALF, 0.1, 0), (HALF, HIGH, 0), (-HALF, HIGH, 0)], [(0, 1, 2, 3), (3, 2, 1, 0)])
    else:
        mesh(m)
    plate(m)


def solid(m: Model) -> None:
    m.box("solid", -HALF, HALF, -0.4, HIGH, -0.04, 0.06, skip="b")


def build(_params: dict) -> None:
    build_levels(fence, solid, seed=8)

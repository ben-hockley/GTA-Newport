"""Runs one asset script and exports what it leaves in the scene.

    python tools/blender/run.py <script.py> <output.glb> '<params as JSON>'

`npm run assets` calls this. The script must define `build(params: dict)`.
"""

import importlib.util
import json
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from lib.scene import export_glb, reset  # noqa: E402


def main() -> None:
    script, output, params = sys.argv[1:4]
    reset()
    random.seed(0)

    spec = importlib.util.spec_from_file_location("asset", script)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.build(json.loads(params))

    export_glb(output)


if __name__ == "__main__":
    main()

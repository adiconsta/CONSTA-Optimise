import sys, subprocess
from playwright.sync_api import sync_playwright
a, b, out = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
FPS = 30
ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-",
                       "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
with sync_playwright() as p:
    br = p.chromium.launch()
    pg = br.new_page(viewport={"width": 1920, "height": 1080})
    pg.goto("file:///tmp/promo/promo.html"); pg.wait_for_timeout(800)
    for f in range(a, b):
        pg.evaluate(f"render({f / FPS})")
        ff.stdin.write(pg.screenshot(type="jpeg", quality=93))
    br.close()
ff.stdin.close(); ff.wait()
print("done", out)

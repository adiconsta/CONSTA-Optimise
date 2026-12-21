"""Doar pentru teste (CI): o cheie P-256 noua, header-ul cu cheia publica si un token semnat ca de server."""
import base64, json, sys, time
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
out = sys.argv[1]; k = ec.generate_private_key(ec.SECP256R1())
spki = base64.b64encode(k.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)).decode()
open(f"{out}/testkey.h", "w").write(f'#define CONSTA_PUBKEY "{spki}"\n')
b64u = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
now = int(time.time() * 1000); body = b64u(json.dumps({"v": 1, "uid": "test", "role": "user", "sh": 1, "iat": now, "exp": now + 86400000}, separators=(",", ":")).encode())
r, s = decode_dss_signature(k.sign(body.encode(), ec.ECDSA(hashes.SHA256())))
open(f"{out}/consta-shaders.key", "w").write(body + "." + b64u(r.to_bytes(32, "big") + s.to_bytes(32, "big")))
print("cheie de test gata")

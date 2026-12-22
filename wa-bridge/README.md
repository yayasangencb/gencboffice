# Jembatan WhatsApp GEN-CB

Layanan kecil berbasis [Baileys](https://github.com/WhiskeySockets/Baileys) yang menjaga satu nomor WhatsApp
tetap terhubung. Aplikasi web di Lovable memanggilnya dari server; browser tidak pernah melihat alamat atau tokennya.
Folder ini tidak ikut di-build oleh Lovable.

Baileys tidak resmi. WhatsApp bisa memblokir nomornya, jadi pakai nomor khusus GEN-CB.

## Pasang (Linux, Node 22.13+)

```sh
cd ~/wa-bridge && npm ci && node test.mjs
umask 077; printf 'WA_BRIDGE_TOKEN=%s\nPORT=4270\n' "$(openssl rand -hex 32)" > .env
mkdir -p ~/.config/systemd/user && cp gencb-wa.service ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now gencb-wa
instabox-port publish 4270 --name gencb-wa
```

Isi `WA_BRIDGE_URL` (URL dari perintah terakhir) dan `WA_BRIDGE_TOKEN` sebagai secret server di Lovable, tanpa awalan
`VITE_`. Lalu buka `/admin#wa` dan pindai QR.

## Sehari-hari

- Log: `journalctl --user -u gencb-wa -f`. Nomor dan isi pesan tidak dicatat.
- Pesan dikirim berjarak acak 8 sampai 20 detik. Isinya dihapus dari antrean begitu diproses.
- `data/session.db` setara dengan akses ke akun WhatsApp itu. Jangan disalin atau di-commit.
- Pembaruan Baileys: baca catatan rilisnya, ubah versi di `package.json`, `npm install`, uji, lalu
  `systemctl --user restart gencb-wa`.

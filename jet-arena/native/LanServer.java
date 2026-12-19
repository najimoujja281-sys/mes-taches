package com.jetarena.game;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * Serveur de la salle, lancé par le téléphone qui crée la partie.
 *
 * - HTTP : sert les fichiers du jeu, pour que les amis sans l'appli jouent dans leur navigateur.
 * - WebSocket : relais entre l'hôte (qui fait tourner la partie) et les joueurs.
 *     hôte -> serveur : "cible|message"  (cible = "*" tous, "-N" tous sauf N, "N" un joueur, "xN" exclure N)
 *     serveur -> hôte : "N|message", "N|+" (arrivée), "N|-" (départ)
 *     joueur <-> serveur : le message tel quel
 * - UDP : annonce la salle sur le Wi-Fi chaque seconde (port 47777) pour qu'elle apparaisse chez les autres.
 *
 * Aucune dépendance Android ici : la classe se teste avec Java seul.
 */
public class LanServer {

    public interface Assets {
        /** Contenu du fichier, ou null s'il n'existe pas. */
        byte[] read(String path);
    }

    public interface RoomListener {
        void onRoom(String ip, String json);
    }

    public static final int DISCOVERY_PORT = 47777;
    private static final String WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final int MAX_MESSAGE = 1 << 20;

    private final Assets assets;
    private final String key;
    private volatile String info = "{}";
    private volatile boolean running;
    private ServerSocket server;
    private int port;
    private volatile Conn host;
    private final Map<Integer, Conn> clients = new ConcurrentHashMap<>();
    private int nextId = 1;
    private Thread beacon;

    public LanServer(Assets assets) {
        this.assets = assets;
        byte[] b = new byte[12];
        new SecureRandom().nextBytes(b);
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format(Locale.ROOT, "%02x", x & 0xff));
        this.key = sb.toString();
    }

    public String getKey() {
        return key;
    }

    public int getPort() {
        return port;
    }

    /** Infos de la salle (objet JSON) envoyées dans l'annonce et sur /room. */
    public void setInfo(String json) {
        if (json != null && json.trim().startsWith("{")) info = json.trim();
    }

    public synchronized int start(int preferredPort) throws IOException {
        if (running) return port;
        IOException last = null;
        for (int p = preferredPort; p < preferredPort + 20; p++) {
            try {
                ServerSocket s = new ServerSocket();
                s.setReuseAddress(true);
                s.bind(new InetSocketAddress(p));
                server = s;
                port = p;
                break;
            } catch (IOException e) {
                last = e;
            }
        }
        if (server == null) throw last != null ? last : new IOException("aucun port libre");
        running = true;
        Thread t = new Thread(this::acceptLoop, "salle-accept");
        t.setDaemon(true);
        t.start();
        beacon = new Thread(this::beaconLoop, "salle-annonce");
        beacon.setDaemon(true);
        beacon.start();
        return port;
    }

    public synchronized void stop() {
        running = false;
        try {
            if (server != null) server.close();
        } catch (IOException ignored) {
        }
        server = null;
        if (beacon != null) beacon.interrupt();
        Conn h = host;
        if (h != null) h.close();
        for (Conn c : new ArrayList<>(clients.values())) c.close();
        clients.clear();
    }

    public boolean isRunning() {
        return running;
    }

    // ---------------------------------------------------------------- connexions

    private void acceptLoop() {
        while (running) {
            try {
                Socket s = server.accept();
                Thread t = new Thread(() -> handle(s), "salle-client");
                t.setDaemon(true);
                t.start();
            } catch (IOException e) {
                if (!running) return;
            }
        }
    }

    private void handle(Socket s) {
        try {
            s.setTcpNoDelay(true);
            s.setSoTimeout(15000);
            InputStream in = new BufferedInputStream(s.getInputStream());
            OutputStream out = s.getOutputStream();
            String head = readHead(in);
            if (head == null) {
                s.close();
                return;
            }
            String[] lines = head.split("\r\n");
            String[] req = lines[0].split(" ");
            if (req.length < 2) {
                s.close();
                return;
            }
            Map<String, String> h = new HashMap<>();
            for (int i = 1; i < lines.length; i++) {
                int c = lines[i].indexOf(':');
                if (c > 0) h.put(lines[i].substring(0, c).trim().toLowerCase(Locale.ROOT), lines[i].substring(c + 1).trim());
            }
            String target = req[1];
            String path = target;
            String query = "";
            int q = target.indexOf('?');
            if (q >= 0) {
                path = target.substring(0, q);
                query = target.substring(q + 1);
            }
            String upgrade = h.get("upgrade");
            if (upgrade != null && upgrade.toLowerCase(Locale.ROOT).contains("websocket")) {
                String wsKey = h.get("sec-websocket-key");
                if (wsKey == null) {
                    s.close();
                    return;
                }
                boolean isHost = path.equals("/host") && query.contains("k=" + key);
                if (!isHost && !path.equals("/ws")) {
                    s.close();
                    return;
                }
                String accept = base64(MessageDigest.getInstance("SHA-1").digest((wsKey + WS_GUID).getBytes(StandardCharsets.ISO_8859_1)));
                String resp = "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n";
                out.write(resp.getBytes(StandardCharsets.ISO_8859_1));
                out.flush();
                s.setSoTimeout(0);
                runSocket(s, in, out, isHost);
            } else {
                serveHttp(out, req[0], path);
                s.close();
            }
        } catch (Exception e) {
            try {
                s.close();
            } catch (IOException ignored) {
            }
        }
    }

    private void runSocket(Socket s, InputStream in, OutputStream out, boolean isHost) {
        int id;
        synchronized (this) {
            id = isHost ? 0 : nextId++;
        }
        Conn c = new Conn(s, out, id, isHost);
        if (isHost) {
            Conn old = host;
            host = c;
            if (old != null) old.close();
            for (Integer cid : clients.keySet()) c.send(cid + "|+");
        } else {
            clients.put(id, c);
            Conn h = host;
            if (h != null) h.send(id + "|+");
        }
        DataInputStream din = new DataInputStream(in);
        try {
            while (running && c.open) {
                String msg = readMessage(din, c);
                if (msg == null) break;
                if (isHost) route(msg);
                else {
                    Conn h = host;
                    if (h != null) h.send(id + "|" + msg);
                }
            }
        } catch (IOException ignored) {
        } finally {
            c.close();
        }
    }

    private void route(String msg) {
        int bar = msg.indexOf('|');
        if (bar <= 0) return;
        String target = msg.substring(0, bar);
        String payload = msg.substring(bar + 1);
        try {
            if (target.equals("*")) {
                byte[] f = frame(1, payload.getBytes(StandardCharsets.UTF_8));
                for (Conn c : clients.values()) c.sendFrame(f);
            } else if (target.startsWith("-")) {
                int except = Integer.parseInt(target.substring(1));
                byte[] f = frame(1, payload.getBytes(StandardCharsets.UTF_8));
                for (Conn c : clients.values()) if (c.id != except) c.sendFrame(f);
            } else if (target.startsWith("x")) {
                Conn c = clients.get(Integer.parseInt(target.substring(1)));
                if (c != null) {
                    if (!payload.isEmpty()) c.send(payload);
                    c.closeSoon();
                }
            } else {
                Conn c = clients.get(Integer.parseInt(target));
                if (c != null) c.send(payload);
            }
        } catch (NumberFormatException ignored) {
        }
    }

    private void closed(Conn c) {
        if (c.isHost) {
            if (host == c) {
                // l'hôte n'est plus là : la salle est fermée pour tout le monde
                host = null;
                for (Conn x : new ArrayList<>(clients.values())) x.closeSoon();
            }
        } else if (clients.remove(c.id) != null) {
            Conn h = host;
            if (h != null) h.send(c.id + "|-");
        }
    }

    private class Conn {
        final Socket sock;
        final OutputStream out;
        final int id;
        final boolean isHost;
        final LinkedBlockingQueue<byte[]> queue = new LinkedBlockingQueue<>();
        volatile boolean open = true;
        volatile boolean closing;

        Conn(Socket sock, OutputStream out, int id, boolean isHost) {
            this.sock = sock;
            this.out = new BufferedOutputStream(out, 16384);
            this.id = id;
            this.isHost = isHost;
            Thread w = new Thread(this::writeLoop, "salle-envoi");
            w.setDaemon(true);
            w.start();
        }

        void send(String text) {
            sendFrame(frame(1, text.getBytes(StandardCharsets.UTF_8)));
        }

        void sendFrame(byte[] f) {
            if (!open || closing) return;
            if (queue.size() > 3000) {
                close();
                return;
            }
            queue.offer(f);
        }

        void closeSoon() {
            if (closing) return;
            queue.offer(frame(8, new byte[]{3, (byte) 0xe8}));
            closing = true;
        }

        private void writeLoop() {
            try {
                while (open) {
                    byte[] f = queue.poll(1, TimeUnit.SECONDS);
                    if (f == null) continue;
                    do {
                        out.write(f);
                        if ((f[0] & 0x0f) == 8) {
                            out.flush();
                            close();
                            return;
                        }
                    } while ((f = queue.poll()) != null);
                    out.flush();
                }
            } catch (Exception e) {
                close();
            }
        }

        void close() {
            synchronized (this) {
                if (!open) return;
                open = false;
            }
            try {
                sock.close();
            } catch (IOException ignored) {
            }
            closed(this);
        }
    }

    // ---------------------------------------------------------------- WebSocket

    private static String readMessage(DataInputStream in, Conn c) throws IOException {
        ByteArrayOutputStream parts = null;
        while (true) {
            int b0 = in.read();
            int b1 = in.read();
            if (b0 < 0 || b1 < 0) return null;
            boolean fin = (b0 & 0x80) != 0;
            int op = b0 & 0x0f;
            boolean masked = (b1 & 0x80) != 0;
            long len = b1 & 0x7f;
            if (len == 126) len = in.readUnsignedShort();
            else if (len == 127) len = in.readLong();
            if (len < 0 || len > MAX_MESSAGE) throw new IOException("message trop long");
            byte[] mask = new byte[4];
            if (masked) in.readFully(mask);
            byte[] data = new byte[(int) len];
            in.readFully(data);
            if (masked) for (int i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
            switch (op) {
                case 8:
                    c.closeSoon();
                    return null;
                case 9:
                    c.sendFrame(frame(10, data));
                    continue;
                case 10:
                    continue;
                case 1:
                case 2:
                    if (fin) return new String(data, StandardCharsets.UTF_8);
                    parts = new ByteArrayOutputStream();
                    parts.write(data);
                    continue;
                case 0:
                    if (parts == null) throw new IOException("suite sans début");
                    parts.write(data);
                    if (parts.size() > MAX_MESSAGE) throw new IOException("message trop long");
                    if (fin) return new String(parts.toByteArray(), StandardCharsets.UTF_8);
                    continue;
                default:
                    throw new IOException("type inconnu " + op);
            }
        }
    }

    static byte[] frame(int opcode, byte[] payload) {
        int n = payload.length;
        int hl = n < 126 ? 2 : (n < 65536 ? 4 : 10);
        byte[] f = new byte[hl + n];
        f[0] = (byte) (0x80 | opcode);
        if (n < 126) {
            f[1] = (byte) n;
        } else if (n < 65536) {
            f[1] = 126;
            f[2] = (byte) (n >>> 8);
            f[3] = (byte) n;
        } else {
            f[1] = 127;
            long ln = n;
            for (int i = 0; i < 8; i++) f[2 + i] = (byte) (ln >>> (56 - 8 * i));
        }
        System.arraycopy(payload, 0, f, hl, n);
        return f;
    }

    // ---------------------------------------------------------------- HTTP

    private static String readHead(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int state = 0;
        while (b.size() < 16384) {
            int c = in.read();
            if (c < 0) return null;
            b.write(c);
            if ((state == 0 || state == 2) && c == '\r') state++;
            else if ((state == 1 || state == 3) && c == '\n') state++;
            else state = c == '\r' ? 1 : 0;
            if (state == 4) return new String(b.toByteArray(), StandardCharsets.ISO_8859_1);
        }
        return null;
    }

    private void serveHttp(OutputStream out, String method, String path) throws IOException {
        if (!method.equals("GET") && !method.equals("HEAD")) {
            respond(out, 405, "text/plain", "Méthode refusée".getBytes(StandardCharsets.UTF_8), method);
            return;
        }
        if (path.equals("/room")) {
            String body = "{\"g\":\"jetarena\",\"port\":" + port + ",\"info\":" + info + "}";
            respond(out, 200, "application/json; charset=utf-8", body.getBytes(StandardCharsets.UTF_8), method);
            return;
        }
        String p;
        try {
            p = URLDecoder.decode(path, "UTF-8");
        } catch (IllegalArgumentException e) {
            p = path;
        }
        if (p.endsWith("/")) p += "index.html";
        while (p.startsWith("/")) p = p.substring(1);
        if (p.contains("..") || p.contains("\\")) {
            respond(out, 404, "text/plain", "Introuvable".getBytes(StandardCharsets.UTF_8), method);
            return;
        }
        byte[] body = assets == null ? null : assets.read(p);
        if (body == null) {
            respond(out, 404, "text/plain; charset=utf-8", "Introuvable".getBytes(StandardCharsets.UTF_8), method);
            return;
        }
        respond(out, 200, contentType(p), body, method);
    }

    private static void respond(OutputStream out, int code, String type, byte[] body, String method) throws IOException {
        String status = code == 200 ? "OK" : code == 404 ? "Not Found" : "Method Not Allowed";
        String head = "HTTP/1.1 " + code + " " + status + "\r\n"
                + "Content-Type: " + type + "\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Cache-Control: no-cache\r\n"
                + "Access-Control-Allow-Origin: *\r\n"
                + "Connection: close\r\n\r\n";
        out.write(head.getBytes(StandardCharsets.ISO_8859_1));
        if (!method.equals("HEAD")) out.write(body);
        out.flush();
    }

    private static String contentType(String p) {
        String l = p.toLowerCase(Locale.ROOT);
        if (l.endsWith(".html")) return "text/html; charset=utf-8";
        if (l.endsWith(".js")) return "text/javascript; charset=utf-8";
        if (l.endsWith(".css")) return "text/css; charset=utf-8";
        if (l.endsWith(".json")) return "application/json; charset=utf-8";
        if (l.endsWith(".webmanifest")) return "application/manifest+json";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".ico")) return "image/x-icon";
        return "application/octet-stream";
    }

    // ---------------------------------------------------------------- annonce UDP

    private void beaconLoop() {
        DatagramSocket ds = null;
        try {
            ds = new DatagramSocket();
            ds.setBroadcast(true);
            List<InetAddress> targets = new ArrayList<>();
            long nextScan = 0;
            while (running) {
                long now = System.currentTimeMillis();
                if (now >= nextScan) {
                    targets = broadcastAddresses();
                    nextScan = now + 4000;
                }
                byte[] msg = ("{\"g\":\"jetarena\",\"port\":" + port + ",\"info\":" + info + "}").getBytes(StandardCharsets.UTF_8);
                for (InetAddress a : targets) {
                    try {
                        ds.send(new DatagramPacket(msg, msg.length, a, DISCOVERY_PORT));
                    } catch (IOException ignored) {
                    }
                }
                Thread.sleep(1000);
            }
        } catch (Exception ignored) {
        } finally {
            if (ds != null) ds.close();
        }
    }

    static List<InetAddress> broadcastAddresses() {
        List<InetAddress> out = new ArrayList<>();
        try {
            out.add(InetAddress.getByName("255.255.255.255"));
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                    InetAddress b = ia.getBroadcast();
                    if (b != null && !out.contains(b)) out.add(b);
                }
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    /** Adresses IPv4 locales de l'appareil, les plus probables (Wi-Fi, partage de connexion) en premier. */
    public static List<String> localAddresses() {
        List<String> good = new ArrayList<>();
        List<String> other = new ArrayList<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                String name = ni.getName().toLowerCase(Locale.ROOT);
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || a.isLoopbackAddress() || a.isLinkLocalAddress()) continue;
                    String ip = a.getHostAddress();
                    boolean wifi = name.startsWith("wlan") || name.startsWith("ap") || name.startsWith("swlan") || name.startsWith("eth") || name.startsWith("en") || name.contains("softap");
                    if (wifi && a.isSiteLocalAddress()) good.add(ip);
                    else if (a.isSiteLocalAddress()) other.add(ip);
                }
            }
        } catch (Exception ignored) {
        }
        good.addAll(other);
        return good;
    }

    // ---------------------------------------------------------------- recherche des salles

    /** Écoute les annonces des salles sur le Wi-Fi. */
    public static class Discovery {
        private volatile boolean running;
        private DatagramSocket socket;

        public synchronized void start(RoomListener listener) throws IOException {
            if (running) return;
            DatagramSocket s = new DatagramSocket(null);
            s.setReuseAddress(true);
            s.setBroadcast(true);
            s.bind(new InetSocketAddress(DISCOVERY_PORT));
            s.setSoTimeout(800);
            socket = s;
            running = true;
            Thread t = new Thread(() -> {
                byte[] buf = new byte[4096];
                while (running) {
                    try {
                        DatagramPacket p = new DatagramPacket(buf, buf.length);
                        s.receive(p);
                        String json = new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8);
                        if (json.startsWith("{") && json.contains("\"jetarena\"")) listener.onRoom(p.getAddress().getHostAddress(), json);
                    } catch (SocketTimeoutException ignored) {
                    } catch (IOException e) {
                        if (!running) break;
                    }
                }
                s.close();
            }, "salle-recherche");
            t.setDaemon(true);
            t.start();
        }

        public synchronized void stop() {
            running = false;
            if (socket != null) socket.close();
            socket = null;
        }
    }

    // ---------------------------------------------------------------- base64 (sans dépendance à l'API Android)

    private static final char[] B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();

    static String base64(byte[] d) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < d.length; i += 3) {
            int b = (d[i] & 0xff) << 16;
            if (i + 1 < d.length) b |= (d[i + 1] & 0xff) << 8;
            if (i + 2 < d.length) b |= d[i + 2] & 0xff;
            sb.append(B64[(b >> 18) & 63]).append(B64[(b >> 12) & 63]);
            sb.append(i + 1 < d.length ? B64[(b >> 6) & 63] : '=');
            sb.append(i + 2 < d.length ? B64[b & 63] : '=');
        }
        return sb.toString();
    }
}

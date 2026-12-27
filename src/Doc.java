package app.oshi.kinoko;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.*;
import java.util.*;

class Doc implements Server.Node {
  static final String[] cols = {
    Document.COLUMN_DOCUMENT_ID,
    Document.COLUMN_DISPLAY_NAME,
    Document.COLUMN_MIME_TYPE,
    Document.COLUMN_SIZE,
    Document.COLUMN_LAST_MODIFIED
  };
  final ContentResolver cr;
  final Uri tree, uri;
  final String name, id;
  final boolean folder;
  final long size, time;

  static Doc open(Context c, String path) throws Exception {
    Uri t = Uri.parse(path);
    ContentResolver r = c.getContentResolver();
    Uri u = DocumentsContract.buildDocumentUriUsingTree(t, DocumentsContract.getTreeDocumentId(t));
    try (Cursor a = r.query(u, cols, null, null, null)) {
      Server.need(a != null && a.moveToFirst(), 403, "โปรดเลือกโฟลเดอร์อีกครั้ง");
      return new Doc(r, t, a);
    }
  }

  Doc(ContentResolver c, Uri t, Cursor a) {
    cr = c;
    tree = t;
    id = a.getString(0);
    name = a.getString(1);
    folder = Document.MIME_TYPE_DIR.equals(a.getString(2));
    size = a.isNull(3) ? -1 : a.getLong(3);
    time = a.getLong(4);
    uri = DocumentsContract.buildDocumentUriUsingTree(t, id);
  }

  public boolean dir() {
    return folder;
  }

  public long size() {
    return size;
  }

  public String name() {
    return name;
  }

  public long modified() {
    return time;
  }

  public List<Server.Node> list() throws Exception {
    List<Server.Node> result = new ArrayList<>();
    try (Cursor a =
        cr.query(
            DocumentsContract.buildChildDocumentsUriUsingTree(tree, id), cols, null, null, null)) {
      if (a == null) throw new IOException();
      while (a.moveToNext()) {
        Doc d = new Doc(cr, tree, a);
        if (d.name != null) result.add(d);
      }
    }
    return result;
  }

  public Server.Node create(String s, boolean dir) throws Exception {
    Uri u =
        DocumentsContract.createDocument(cr, uri, dir ? Document.MIME_TYPE_DIR : Server.mime(s), s);
    if (u == null) throw new IOException();
    try (Cursor a = cr.query(u, cols, null, null, null)) {
      if (a == null || !a.moveToFirst()) throw new IOException();
      return new Doc(cr, tree, a);
    }
  }

  public InputStream read() throws Exception {
    return Objects.requireNonNull(cr.openInputStream(uri));
  }

  public OutputStream write() throws Exception {
    return Objects.requireNonNull(cr.openOutputStream(uri, "wt"));
  }

  public void delete() throws Exception {
    if (!DocumentsContract.deleteDocument(cr, uri)) throw new IOException();
  }

  public void rename(String n) throws Exception {
    if (DocumentsContract.renameDocument(cr, uri, n) == null) throw new IOException();
  }

  public void move(Server.Node p, Server.Node to) throws Exception {
    if (DocumentsContract.moveDocument(cr, uri, ((Doc) p).uri, ((Doc) to).uri) == null)
      throw new IOException();
  }
}

#!/usr/bin/env python3
"""Schreibt über die API des Datei-Workers in die App: Kosten, Aufgaben, Tagebuch, Notizen,
Kontakte und Gespräche – und liest, sucht und wertet aus.

Gedacht für eine Claude-Sitzung, in der jemand sagt „ich habe Schrauben für 12,40 € bei
Hornbach geholt“. Felder und Regeln: worker/README.md, Abschnitt „API“.

Braucht zwei Umgebungsvariablen:
  RENO_API_URL    Adresse des Workers, wie VITE_FILES_URL
  RENO_API_TOKEN  ein Token aus der App (Einstellungen → API-Zugang)

  python3 tools/api/reno.py whoami
  python3 tools/api/reno.py catalog                              # Kategorien, Personen, Gewerke …
  python3 tools/api/reno.py add costs '{"amountGross": 12.4, "vendor": "Hornbach", "description": "Schrauben", "category": "Material allgemein"}'
  python3 tools/api/reno.py add tasks '{"title": "Fliesenkleber nachkaufen", "assignees": ["Thomas"]}'
  python3 tools/api/reno.py add tasks '{"title": "Fliesenleger anrufen", "reminderAt": "2026-10-14T08:30"}'
  python3 tools/api/reno.py add diary '{"text": "Schlitze für die Leitungen gestemmt.", "present": ["Thomas", "Wolfgang"]}'
  python3 tools/api/reno.py add notes '{"text": "Estrich braucht 4 Wochen"}'
  python3 tools/api/reno.py add contactLogs '{"contact": "Müller", "text": "Kommt Donnerstag", "channel": "Anruf"}'
  python3 tools/api/reno.py update costs <id> '{"amountGross": 15}'          # eigene Einträge: alle Felder
  python3 tools/api/reno.py update tasks <id> '{"appendText": "Termin steht"}'
  python3 tools/api/reno.py summary --group-by trade [--from 2026-10-01]
  python3 tools/api/reno.py search estrich
  python3 tools/api/reno.py list costs --since 2026-10-01
  python3 tools/api/reno.py list tasks                           # offene Aufgaben
  python3 tools/api/reno.py list contacts --query elektro
  python3 tools/api/reno.py done <aufgaben-id>
  python3 tools/api/reno.py delete costs <id>                    # nur, was über die API kam
  python3 tools/api/reno.py model get ist -o haus-ist.json       # Hausdatei des Bestands (soll: Planung)
  python3 tools/api/reno.py model propose haus-ist.json --note "EG-Wand verschoben"
  python3 tools/api/reno.py model withdraw ist                   # offenen Vorschlag zurückziehen
  python3 tools/api/reno.py model drafts                         # Varianten des Plans
  python3 tools/api/reno.py model get soll --draft "Vorschlag Papa" -o papa.json
  python3 tools/api/reno.py model save-draft "Vorschlag Papa" papa.json --note "Tür 50 cm weiter"
  python3 tools/api/reno.py furniture get [--floor OG] [--room Schlafzimmer]   # Möbel des Plans
  python3 tools/api/reno.py furniture save '[{"type": "bett", "room": "Schlafzimmer", "rot": 180}]'
  python3 tools/api/reno.py furniture save '[{"id": "<id>", "x": 8200}]'      # nur Genanntes ändert sich
  python3 tools/api/reno.py furniture delete <id> [<id> …]

Ein Modell-Vorschlag ist nicht veröffentlicht: die App prüft und baut ihn unter
Einstellungen → 3D-Modelle, dort wird er per Knopf zur neuen Version.
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request


COLLECTIONS = ["costs", "tasks", "diary", "notes", "contacts", "contactLogs"]
VARIANTS = ["ist", "soll", "aktuell"]


def read_json(raw: str) -> dict:
    try:
        return json.loads(sys.stdin.read() if raw == "-" else raw)
    except ValueError as error:
        sys.exit(f"kein gültiges JSON: {error}")


def call(method: str, path: str, body: dict | None = None):
    base = os.environ.get("RENO_API_URL", "").rstrip("/")
    token = os.environ.get("RENO_API_TOKEN", "")
    if not base or not token:
        sys.exit("RENO_API_URL und RENO_API_TOKEN fehlen (siehe worker/README.md, „API“).")
    data = None if body is None else json.dumps(body).encode("utf-8")
    request = urllib.request.Request(
        f"{base}/api/v1{path}",
        data=data,
        method=method,
        # Cloudflare weist den Standard-User-Agent von urllib ab (error code 1010)
        headers={"authorization": f"Bearer {token}", "content-type": "application/json", "user-agent": "reno-api-cli/1.0"},
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        text = error.read().decode("utf-8", "replace")
        try:
            text = json.loads(text).get("error", text)
        except (ValueError, AttributeError):
            pass
        sys.exit(f"{error.code}: {text}")
    except urllib.error.URLError as error:
        sys.exit(f"{base} nicht erreichbar: {error.reason} (Netzwerkzugriff der Umgebung prüfen)")


def run_model(args) -> dict:
    if args.action == "drafts":
        return call("GET", "/model/drafts")
    if args.action == "save-draft":
        raw = sys.stdin.read() if args.file == "-" else open(args.file, encoding="utf-8").read()
        body = {"source": raw}
        if args.note:
            body["note"] = args.note
        return call("PUT", f"/model/drafts/{urllib.parse.quote(args.name, safe='')}", body)
    if args.action == "get":
        draft = getattr(args, "draft", None)
        if draft and args.variant != "soll":
            sys.exit("Varianten gibt es nur für den Plan (soll).")
        path = f"/model/drafts/{urllib.parse.quote(draft, safe='')}" if draft else f"/model/{args.variant}"
        result = call("GET", path)
        text = result.pop("sourceText", None)
        if args.output:
            if text is None:
                sys.exit(result.get("sourceMissing", "Die Veröffentlichung hat keine Hausdatei."))
            with open(args.output, "w", encoding="utf-8") as out:
                out.write(text if text.endswith("\n") else text + "\n")
            result["written"] = args.output
        elif text is not None:
            result["sourceBytes"] = len(text.encode("utf-8"))
            result["hint"] = "-o <datei> schreibt die Hausdatei"
        return result
    if args.action == "propose":
        raw = sys.stdin.read() if args.file == "-" else open(args.file, encoding="utf-8").read()
        try:
            variant = json.loads(raw.lstrip("\ufeff")).get("variant")
        except (ValueError, AttributeError):
            sys.exit("Die Hausdatei ist kein gültiges JSON.")
        if variant not in VARIANTS:
            sys.exit(f"variant in der Datei muss {', '.join(VARIANTS)} sein")
        body = {"source": raw}
        if args.note:
            body["note"] = args.note
        return call("PUT", f"/model/{variant}/proposal", body)
    return call("DELETE", f"/model/{args.variant}/proposal")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("whoami", help="welches Token, welche Rechte")
    sub.add_parser("catalog", help="Auswahlwerte, Gewerke, Phasen, heutiges Datum")
    add = sub.add_parser("add", help="Eintrag anlegen")
    add.add_argument("collection", choices=COLLECTIONS)
    add.add_argument("json", help="die Felder als JSON-Objekt, oder - für stdin")
    lst = sub.add_parser("list", help="letzte Einträge")
    lst.add_argument("collection", choices=COLLECTIONS)
    lst.add_argument("--query", help="nur Einträge mit diesen Wörtern")
    lst.add_argument("--contact", help="contactLogs: nur mit diesem Kontakt")
    lst.add_argument("--since", help="JJJJ-MM-TT")
    lst.add_argument("--limit", type=int)
    lst.add_argument("--all", action="store_true", help="Aufgaben: auch erledigte")
    done = sub.add_parser("done", help="Aufgabe abhaken")
    done.add_argument("id")
    delete = sub.add_parser("delete", help="über die API angelegten Eintrag löschen")
    delete.add_argument("collection", choices=COLLECTIONS)
    delete.add_argument("id")
    update = sub.add_parser("update", help="Eintrag ändern")
    update.add_argument("collection", choices=COLLECTIONS)
    update.add_argument("id")
    update.add_argument("json", help="die Änderungen als JSON-Objekt, oder - für stdin")
    summary = sub.add_parser("summary", help="Kosten summieren")
    summary.add_argument("--group-by", default="category", help="category, trade, month, paidBy, paymentStatus, room")
    for name in ("from", "to", "category", "trade", "paidBy", "paymentStatus", "room"):
        summary.add_argument(f"--{name}")
    search = sub.add_parser("search", help="in allen Einträgen suchen")
    search.add_argument("query", nargs="+")
    model = sub.add_parser("model", help="Hausmodell (Hausdatei reno-haus/1) lesen oder vorschlagen")
    model_sub = model.add_subparsers(dest="action", required=True)
    model_get = model_sub.add_parser("get", help="veröffentlichte Hausdatei holen")
    model_get.add_argument("variant", choices=VARIANTS)
    model_get.add_argument("-o", "--output", help="Hausdatei in diese Datei schreiben (sonst nur die Angaben)")
    model_get.add_argument("--draft", help="nur soll: Name oder id einer Variante des Plans statt des veröffentlichten")
    model_sub.add_parser("drafts", help="Varianten des Plans auflisten")
    model_save = model_sub.add_parser("save-draft", help="Hausdatei einer Variante speichern (neu, wenn es den Namen nicht gibt)")
    model_save.add_argument("name", help="Name oder id der Variante, z. B. \"Vorschlag Papa\"")
    model_save.add_argument("file", help="die Hausdatei (variant soll), oder - für stdin")
    model_save.add_argument("--note", help="worum es in der Variante geht")
    model_propose = model_sub.add_parser("propose", help="geänderte Hausdatei als Vorschlag hochladen")
    model_propose.add_argument("file", help="die Hausdatei, oder - für stdin")
    model_propose.add_argument("--note", help="was sich ändert, ein Satz")
    model_withdraw = model_sub.add_parser("withdraw", help="offenen Vorschlag zurückziehen")
    model_withdraw.add_argument("variant", choices=VARIANTS)
    furniture = sub.add_parser("furniture", help="Möbel des Plans lesen, aufstellen, ändern, entfernen")
    furniture_sub = furniture.add_subparsers(dest="action", required=True)
    furniture_get = furniture_sub.add_parser("get", help="Möbel mit Raum, dazu Katalogtypen und Räume")
    furniture_get.add_argument("--floor", choices=("KG", "EG", "OG", "GAR"))
    furniture_get.add_argument("--room", help="Raum der Planung, Name oder id")
    furniture_save = furniture_sub.add_parser("save", help="Stücke aufstellen (ohne id) oder ändern (mit id)")
    furniture_save.add_argument("json", help="ein Stück oder eine Liste als JSON, oder - für stdin")
    furniture_delete = furniture_sub.add_parser("delete", help="Stücke entfernen")
    furniture_delete.add_argument("ids", nargs="+")
    args = parser.parse_args()

    if args.command == "furniture":
        if args.action == "get":
            query = {k: v for k, v in {"floor": args.floor, "room": args.room}.items() if v}
            result = call("GET", "/furniture" + (f"?{urllib.parse.urlencode(query)}" if query else ""))
        elif args.action == "save":
            data = read_json(args.json)
            result = call("PUT", "/furniture", {"items": data if isinstance(data, list) else [data]})
        else:
            result = {"deleted": [call("DELETE", f"/furniture/{urllib.parse.quote(i)}") for i in args.ids]}
        print(json.dumps(result, ensure_ascii=False, indent=1))
        return

    if args.command == "model":
        print(json.dumps(run_model(args), ensure_ascii=False, indent=1))
        return

    if args.command == "whoami":
        result = call("GET", "")
    elif args.command == "catalog":
        result = call("GET", "/catalog")
    elif args.command == "add":
        result = call("POST", f"/{args.collection}", read_json(args.json))
    elif args.command == "update":
        result = call("PATCH", f"/{args.collection}/{urllib.parse.quote(args.id)}", read_json(args.json))
    elif args.command == "summary":
        names = ("from", "to", "category", "trade", "paidBy", "paymentStatus", "room")
        query = {"groupBy": args.group_by, **{n: getattr(args, n) for n in names if getattr(args, n)}}
        result = call("GET", f"/costs/summary?{urllib.parse.urlencode(query)}")
    elif args.command == "search":
        result = call("GET", f"/search?{urllib.parse.urlencode({'q': ' '.join(args.query)})}")
    elif args.command == "list":
        query = {
            k: v
            for k, v in {"since": args.since, "limit": args.limit, "open": "false" if args.all else None, "query": args.query, "contact": args.contact}.items()
            if v
        }
        result = call("GET", f"/{args.collection}" + (f"?{urllib.parse.urlencode(query)}" if query else ""))
    elif args.command == "done":
        result = call("POST", f"/tasks/{urllib.parse.quote(args.id)}/done")
    else:
        result = call("DELETE", f"/{args.collection}/{urllib.parse.quote(args.id)}")
    print(json.dumps(result, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()

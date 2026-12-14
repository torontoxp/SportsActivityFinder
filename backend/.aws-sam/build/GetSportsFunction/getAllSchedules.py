"""Return the current Toronto schedule as one searchable snapshot."""

import json

import boto3


SCHEDULES_TABLE = "sports-schedules-TorontoXP"
CENTERS_TABLE = "community-centers-TorontoXP"
HEADERS = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=300",
}

dynamodb = boto3.resource("dynamodb")


def scan_schedules():
    table = dynamodb.Table(SCHEDULES_TABLE)
    items = []
    arguments = {}
    while True:
        response = table.scan(**arguments)
        items.extend(response.get("Items", []))
        if "LastEvaluatedKey" not in response:
            return items
        arguments["ExclusiveStartKey"] = response["LastEvaluatedKey"]


def get_centres(ids):
    centres = {}
    for start in range(0, len(ids), 100):
        keys = [{"community_center_id": centre_id} for centre_id in ids[start:start + 100]]
        response = dynamodb.batch_get_item(
            RequestItems={CENTERS_TABLE: {"Keys": keys}}
        )
        for centre in response.get("Responses", {}).get(CENTERS_TABLE, []):
            centres[centre["community_center_id"]] = centre
        pending = response.get("UnprocessedKeys", {})
        for _ in range(3):
            if not pending:
                break
            response = dynamodb.batch_get_item(RequestItems=pending)
            for centre in response.get("Responses", {}).get(CENTERS_TABLE, []):
                centres[centre["community_center_id"]] = centre
            pending = response.get("UnprocessedKeys", {})
        if pending:
            raise RuntimeError("Could not load all centre details")
    return centres


def handler(event, context):
    try:
        schedules = scan_schedules()
        ids = sorted({item.get("community_center_id") for item in schedules
                      if item.get("community_center_id")})
        centres = get_centres(ids)
        rows = []
        for schedule in schedules:
            centre_id = schedule.get("community_center_id", "")
            centre = centres.get(centre_id, {})
            address = centre.get("address", "")
            rows.append({
                "schedule_id": schedule.get("schedule_id", ""),
                "sport": schedule.get("sport", ""),
                "day_of_week": schedule.get("day_of_week", ""),
                "slots": schedule.get("slots", []),
                "age_group": schedule.get("age_group", ""),
                "tags": schedule.get("tags", []),
                "notes": schedule.get("notes", ""),
                "community_center_id": centre_id,
                "name": centre.get("name", "Unknown Centre"),
                "address": address,
                "district": centre.get("district", ""),
                "ward": centre.get("ward", ""),
                "website": centre.get("website", ""),
                "phone": centre.get("phone", ""),
                "lat": float(centre["lat"]) if centre.get("lat") is not None else None,
                "lng": float(centre["lng"]) if centre.get("lng") is not None else None,
                "isFree": centre.get("isFree", False),
                "is_drop_in": schedule.get("is_drop_in", True),
                "maps_url": (
                    "https://www.google.com/maps/search/?api=1&query="
                    + address.replace(" ", "+") if address else ""
                ),
            })
        return {"statusCode": 200, "headers": HEADERS, "body": json.dumps(rows)}
    except Exception as error:
        print(f"getAllSchedules error: {error}")
        return {
            "statusCode": 500,
            "headers": HEADERS,
            "body": json.dumps({"message": "Could not load schedules"}),
        }

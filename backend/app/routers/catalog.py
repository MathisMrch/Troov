"""Catégories, marques, états : CRUD via une factory, schémas alignés sur la base."""
from fastapi import APIRouter, Depends, HTTPException, Response, status
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app import graph_sync
from app.db.mongo import db
from app.schemas.catalog import CatalogIn, CatalogOut, ConditionIn, ConditionOut
from app.security import get_current_user
from app.utils import best_effort


def _next_id(counter: str) -> int:
    doc = db.counters.find_one_and_update(
        {"_id": counter}, {"$inc": {"seq": 1}},
        upsert=True, return_document=ReturnDocument.AFTER)
    return int(doc["seq"])


def _slug(name: str) -> str:
    return name.strip().lower().replace(" ", "-")


def make_catalog_router(*, prefix, collection, name_field, ref_field,
                        in_model, out_model, graph_label=None) -> APIRouter:
    router = APIRouter(prefix=prefix, tags=[collection])
    coll = db[collection]

    def out(d) -> dict:
        return {"id": int(d["_id"]), name_field: d[name_field], "slug": d["slug"]}

    def sync(d):
        if graph_label:
            best_effort(graph_sync.upsert_ref, graph_label, int(d["_id"]), d[name_field], d["slug"])

    @router.get("", response_model=list[out_model])
    def list_all():
        return [out(d) for d in coll.find().sort("_id", 1)]

    @router.get("/{item_id}", response_model=out_model)
    def get_one(item_id: int):
        d = coll.find_one({"_id": item_id})
        if not d:
            raise HTTPException(404, "Introuvable")
        return out(d)

    @router.post("", response_model=out_model, status_code=status.HTTP_201_CREATED)
    def create(payload: in_model, _user: dict = Depends(get_current_user)):
        value = getattr(payload, name_field).strip()
        doc = {"_id": _next_id(collection), name_field: value, "slug": _slug(value)}
        try:
            coll.insert_one(doc)
        except DuplicateKeyError:
            raise HTTPException(409, "Existe déjà")
        sync(doc)
        return out(doc)

    @router.put("/{item_id}", response_model=out_model)
    def rename(item_id: int, payload: in_model, _user: dict = Depends(get_current_user)):
        value = getattr(payload, name_field).strip()
        try:
            doc = coll.find_one_and_update(
                {"_id": item_id},
                {"$set": {name_field: value, "slug": _slug(value)}},
                return_document=ReturnDocument.AFTER)
        except DuplicateKeyError:
            raise HTTPException(409, "Existe déjà")
        if not doc:
            raise HTTPException(404, "Introuvable")
        sync(doc)
        return out(doc)

    @router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
    def delete(item_id: int, _user: dict = Depends(get_current_user)):
        if db.listings.count_documents({ref_field: item_id}, limit=1):
            raise HTTPException(409, "Utilisé par des annonces")
        if coll.delete_one({"_id": item_id}).deleted_count == 0:
            raise HTTPException(404, "Introuvable")
        if graph_label:
            best_effort(graph_sync.delete_ref, graph_label, item_id)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    return router


categories_router = make_catalog_router(
    prefix="/categories", collection="categories", name_field="name",
    ref_field="categoryId", in_model=CatalogIn, out_model=CatalogOut, graph_label="Category")

brands_router = make_catalog_router(
    prefix="/brands", collection="brands", name_field="name",
    ref_field="brandId", in_model=CatalogIn, out_model=CatalogOut, graph_label="Brand")

conditions_router = make_catalog_router(
    prefix="/conditions", collection="conditions", name_field="label",
    ref_field="conditionId", in_model=ConditionIn, out_model=ConditionOut)
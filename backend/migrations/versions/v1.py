from alembic import op

revision = "v1"
down_revision = None


def upgrade():
    c = op.get_bind()
    if c.exec_driver_sql("pragma user_version").scalar():
        return
    for q in [
        "create table projects(id text primary key,name text,config text,created integer,updated integer,demo integer)",
        "create table audit(id text primary key,p text,t integer,msg text)",
        "create table traffic(id text primary key,p text references projects on delete cascade,t integer,host text,path text,method text,status integer,ms integer,size integer,mime text,body text,sid text,direction text,scheme text,star integer,note text)",
        "create index recent on traffic(p,t desc)",
        "create index paths on traffic(p,host,path)",
        "pragma user_version=1",
    ]:
        c.exec_driver_sql(q)

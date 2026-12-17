from alembic import op
revision='v3'
down_revision='v2'
def upgrade():
 for name,columns in [
 ('documents','kind text,title text,data text'),
 ('jobs','kind text,state text,total integer'),
 ('results','job text references jobs on delete cascade,seq integer,data text'),
 ('operations','module text,state text,duration integer,correlation text')]:
  op.execute(f'create table {name}(id text primary key,p text not null references projects on delete cascade,t integer,{columns})')
  op.execute(f'create index {name}_project on {name}(p,t desc)')
 op.execute('create index job_results on results(job,seq)')
def downgrade():
 for name in ['operations','results','jobs','documents']:op.execute('drop table '+name)


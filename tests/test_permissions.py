"""Household operation is shared; membership remains server-side admin-only."""
import ast
from pathlib import Path
from types import SimpleNamespace
from copy import deepcopy
import unittest
import test_configuration as config_tests

class PermissionsTests(unittest.IsolatedAsyncioTestCase):
 asyncSetUp=config_tests.ConfigurationTests.asyncSetUp
 async def save(self, proposed, scope='devices', admin=False):
  self.conn.user=SimpleNamespace(is_admin=admin)
  await self.env['ws_save'](self.hass,self.conn,{'id':1,'settings':proposed,'scope':scope})
 async def test_member_can_edit_existing_settings(self):
  proposed=deepcopy(self.config);proposed['devices'][0].update(name='New name',enabled=False,profile='evening')
  await self.save(proposed)
  self.assertFalse(self.errors);self.assertFalse(self.runtime['settings']['devices'][0]['enabled']);self.tick.assert_awaited_once()
 async def test_member_can_change_mode_and_times(self):
  proposed=deepcopy(self.config);proposed['season']='reduced'
  await self.save(proposed,'season');self.assertFalse(self.errors);self.assertEqual(self.runtime['settings']['season'],'reduced')
  proposed['times']['morning_on']['time']='06:15'
  await self.save(proposed,'times');self.assertFalse(self.errors);self.assertEqual(self.runtime['settings']['times']['morning_on']['time'],'06:15')
 async def test_member_cannot_add_remove_or_replace_in_any_scope(self):
  for scope in ('devices','all'):
   for operation in ('add','remove','replace','change-id'):
    proposed=deepcopy(self.config)
    if operation=='add':proposed['devices'].append({**proposed['devices'][0],'id':'2','entity_id':'switch.other'})
    elif operation=='remove':proposed['devices']=[]
    elif operation=='replace':proposed['devices'][0]['entity_id']='switch.other'
    else:proposed['devices'][0]['id']='new-id'
    await self.save(proposed,scope)
    self.assertEqual(self.errors[-1][1],'unauthorized');self.assertEqual(self.runtime['settings'],self.config)
  self.tick.assert_not_awaited()
 async def test_admin_can_add_and_remove(self):
  proposed=deepcopy(self.config);proposed['devices'].append({**proposed['devices'][0],'id':'2','entity_id':'switch.other'})
  await self.save(proposed,admin=True);self.assertFalse(self.errors);self.assertEqual(len(self.runtime['settings']['devices']),2)
  proposed['devices']=[];await self.save(proposed,admin=True);self.assertFalse(self.errors);self.assertEqual(self.runtime['settings']['devices'],[])
 async def test_stale_member_save_cannot_restore_removed_participant(self):
  self.runtime['settings']['devices']=[]
  await self.save(self.config)
  self.assertEqual(self.errors[-1][1],'unauthorized');self.assertEqual(self.runtime['settings']['devices'],[])
 def test_operational_websocket_handlers_no_longer_require_admin(self):
  path=Path(__file__).parents[1]/'custom_components/weihnachtszentrale/__init__.py'
  tree=ast.parse(path.read_text())
  names={'ws_get','ws_save','ws_light','ws_enable','ws_engine','ws_actions','ws_preview','ws_device_fields','ws_cover_options'}
  handlers=[n for n in tree.body if isinstance(n,ast.AsyncFunctionDef) and n.name in names]
  self.assertEqual({n.name for n in handlers},names)
  for node in handlers:self.assertFalse(any('require_admin' in ast.unparse(d) for d in node.decorator_list))

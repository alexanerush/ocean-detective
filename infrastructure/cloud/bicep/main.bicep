targetScope = 'resourceGroup'
param location string = resourceGroup().location
param vmSize string = 'Standard_B2as_v2'
param adminUsername string = 'oceanadmin'
param sshPublicKey string
param sshSourceCidr string
var suffix = uniqueString(subscription().subscriptionId, resourceGroup().id)
resource nsg 'Microsoft.Network/networkSecurityGroups@2023-09-01' = {
  name: 'nsg-ocean-detective'
  location: location
  properties: {
    securityRules: [for (port, i) in [22, 80, 443]: {
      name: 'Allow-${port}'
      properties: {
        priority: 100 + i * 10
        direction: 'Inbound'
        access: 'Allow'
        protocol: 'Tcp'
        sourcePortRange: '*'
        destinationPortRange: string(port)
        sourceAddressPrefix: port == 22 ? sshSourceCidr : 'Internet'
        destinationAddressPrefix: '*'
      }
    }]
  }
}
resource vnet 'Microsoft.Network/virtualNetworks@2023-09-01' = {
  name: 'vnet-ocean-detective'
  location: location
  properties: {
    addressSpace: { addressPrefixes: ['10.20.0.0/16'] }
    subnets: [{
      name: 'application'
      properties: {
        addressPrefix: '10.20.1.0/24'
        networkSecurityGroup: { id: nsg.id }
      }
    }]
  }
}
resource pip 'Microsoft.Network/publicIPAddresses@2023-09-01' = {
  name: 'pip-ocean-detective'
  location: location
  sku: { name: 'Standard' }
  properties: {
    publicIPAllocationMethod: 'Static'
    dnsSettings: { domainNameLabel: 'ocean-detective-${suffix}' }
  }
}
resource nic 'Microsoft.Network/networkInterfaces@2023-09-01' = {
  name: 'nic-ocean-detective'
  location: location
  properties: {
    ipConfigurations: [{
      name: 'primary'
      properties: {
        privateIPAllocationMethod: 'Dynamic'
        subnet: { id: '${vnet.id}/subnets/application' }
        publicIPAddress: { id: pip.id }
      }
    }]
  }
}
resource vm 'Microsoft.Compute/virtualMachines@2024-03-01' = {
  name: 'vm-ocean-detective'
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    hardwareProfile: { vmSize: vmSize }
    storageProfile: {
      imageReference: {
        publisher: 'Canonical'
        offer: 'ubuntu-24_04-lts'
        sku: 'server'
        version: 'latest'
      }
      osDisk: {
        createOption: 'FromImage'
        diskSizeGB: 64
        managedDisk: { storageAccountType: 'StandardSSD_LRS' }
        deleteOption: 'Delete'
      }
    }
    osProfile: {
      computerName: 'vm-ocean-detective'
      adminUsername: adminUsername
      linuxConfiguration: {
        disablePasswordAuthentication: true
        ssh: {
          publicKeys: [{
            path: '/home/${adminUsername}/.ssh/authorized_keys'
            keyData: sshPublicKey
          }]
        }
      }
    }
    networkProfile: {
      networkInterfaces: [{
        id: nic.id
        properties: { deleteOption: 'Delete' }
      }]
    }
    diagnosticsProfile: { bootDiagnostics: { enabled: true } }
  }
}
resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: 'ocean${suffix}'
  location: location
  kind: 'StorageV2'
  sku: { name: 'Standard_LRS' }
  properties: {
    supportsHttpsTrafficOnly: true
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: false
    allowSharedKeyAccess: false
    accessTier: 'Hot'
  }
}
resource blob 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
}
resource models 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blob
  name: 'models'
  properties: { publicAccess: 'None' }
}
resource analyses 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blob
  name: 'analyses'
  properties: { publicAccess: 'None' }
}
resource vault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: 'kv-ocean-${suffix}'
  location: location
  properties: {
    tenantId: subscription().tenantId
    sku: {
      family: 'A'
      name: 'standard'
    }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 7
    accessPolicies: []
  }
}
resource modelReader 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: models
  name: guid(models.id, vm.id, 'blob-reader')
  properties: {
    principalId: vm.identity.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '2a2b9908-6ea1-4ae2-8e65-a410df84e7d1')
  }
}
resource analysisContributor 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: analyses
  name: guid(analyses.id, vm.id, 'blob-contributor')
  properties: {
    principalId: vm.identity.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', 'ba92f5b4-2d11-453d-a403-e96b0029c9fe')
  }
}
// Secret-level RBAC is configured after secret initialization.
output vmName string = vm.name
output publicIpAddress string = pip.properties.ipAddress
output fqdn string = pip.properties.dnsSettings.fqdn
output storageAccount string = storage.name
output keyVaultName string = vault.name
